-- =============================================================================
-- QuizRush — join limits that work for a 200-person room on one Wi-Fi
--
-- Everyone on an office or venue network shares one public IP. The old
-- per-IP limits (40 PIN lookups and 60 joins a minute) turned most of a large
-- room away during the first minute. Guessing PINs is what the limits are
-- for, and guessing produces wrong PINs, so:
--
--   * wrong PINs stay strict: 30 a minute per IP, after which lookups and
--     joins from that IP are refused for the rest of the minute;
--   * successful lookups and joins get a loose ceiling (600 lookups and 300
--     joins a minute per IP), enough to fill a 200-player room at once.
-- =============================================================================

-- Hits so far in the current fixed window (read-only twin of rate_limited).
create or replace function private.rate_hits(p_key text, p_window_seconds int)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select hits from private.rate_limits
    where key = p_key
      and window_start = to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)
  ), 0);
$$;

create or replace function public.lookup_pin(p_pin text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ip text := private.client_ip();
  v_pin text := upper(regexp_replace(coalesce(p_pin, ''), '[^A-Za-z0-9]', '', 'g'));
  s public.sessions;
  m public.game_modes;
begin
  if private.rate_limited('pin:' || v_ip, 600, 60) or private.rate_hits('pinmiss:' || v_ip, 60) >= 30 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if v_pin !~ '^[A-HJ-NP-Z2-9]{6}$' then
    perform private.rate_limited('pinmiss:' || v_ip, 30, 60);
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  select * into s from public.sessions where pin = v_pin and status <> 'completed';
  if not found then
    perform private.rate_limited('pinmiss:' || v_ip, 30, 60);
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  if s.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'session_expired');
  end if;
  select * into m from public.game_modes where id = s.mode_id;
  return jsonb_build_object(
    'ok', true,
    'session', jsonb_build_object(
      'id', s.id, 'title', s.title, 'status', s.status,
      'mode', jsonb_build_object('id', m.id, 'name', m.name),
      'player_count', (select count(*) from public.players where session_id = s.id and not is_removed),
      'joinable', s.status in ('created', 'waiting')
                  or (s.status in ('in_progress', 'paused') and (s.settings ->> 'allow_late_join')::boolean)
    )
  );
end;
$$;

create or replace function public.join_session(p_pin text, p_nickname text, p_avatar text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ip text := private.client_ip();
  v_pin text := upper(regexp_replace(coalesce(p_pin, ''), '[^A-Za-z0-9]', '', 'g'));
  s public.sessions;
  v_nick text;
  v_key text;
  v_avatar text;
  v_count int;
  v_team int;
  v_token text;
  v_player_id uuid;
begin
  -- A whole office on one Wi-Fi shares one public IP, so successful joins get
  -- a loose ceiling (a 200-player room fills in a minute). Wrong PINs are what
  -- guessing produces, and those stay strict.
  if private.rate_limited('join:' || v_ip, 300, 60) or private.rate_hits('pinmiss:' || v_ip, 60) >= 30 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if v_pin !~ '^[A-HJ-NP-Z2-9]{6}$' then
    perform private.rate_limited('pinmiss:' || v_ip, 30, 60);
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;

  select * into s from public.sessions where pin = v_pin and status <> 'completed';
  if not found then
    perform private.rate_limited('pinmiss:' || v_ip, 30, 60);
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  if s.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'session_expired');
  end if;
  if s.status in ('in_progress', 'paused') and not (s.settings ->> 'allow_late_join')::boolean then
    return jsonb_build_object('ok', false, 'error', 'game_already_started');
  end if;

  v_nick := private.clean_nickname(p_nickname);
  if v_nick is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_nickname');
  end if;
  v_key := lower(regexp_replace(v_nick, '\s+', '', 'g'));
  v_avatar := case when private.valid_avatar(p_avatar) then p_avatar else 'fox' end;

  select count(*) into v_count from public.players where session_id = s.id and not is_removed;
  if v_count >= (s.settings ->> 'max_players')::int then
    return jsonb_build_object('ok', false, 'error', 'session_full');
  end if;

  if (s.settings ->> 'teams')::int > 0 then
    v_team := (v_count % (s.settings ->> 'teams')::int) + 1;
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.players (session_id, nickname, nickname_key, avatar, team, token_hash)
  values (s.id, v_nick, v_key, v_avatar, v_team, extensions.digest(v_token, 'sha256'))
  on conflict (session_id, nickname_key) do nothing
  returning id into v_player_id;

  if v_player_id is null then
    return jsonb_build_object('ok', false, 'error', 'nickname_taken');
  end if;

  return jsonb_build_object(
    'ok', true,
    'session_id', s.id,
    'player_id', v_player_id,
    'token', v_token,
    'nickname', v_nick,
    'avatar', v_avatar,
    'team', v_team
  );
end;
$$;
