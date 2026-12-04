-- =============================================================================
-- QuizRush — game engine (server-authoritative)
-- -----------------------------------------------------------------------------
-- Everything that changes game state lives here as SECURITY DEFINER functions:
--
--   private.*  internal helpers (not callable through the API)
--   public.*   RPCs, each granted explicitly at the bottom of this file
--
-- Time is owned by the database. Rounds carry opens_at / ends_at timestamps set
-- with now(); clients only *display* countdowns. Time-based transitions are
-- applied lazily and idempotently by private.sync_session(), which every state
-- read calls, so a round closes on time even if the host disconnects.
--
-- Lock order (to avoid deadlocks): session row -> round row.
--   host actions / sync:  sessions FOR NO KEY UPDATE, then rounds FOR NO KEY UPDATE
--   player submissions:   rounds FOR SHARE (serialises with reveal, not with each other)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Small helpers
-- -----------------------------------------------------------------------------
create or replace function private.int_setting(p jsonb, k text, lo int, hi int, d int)
returns int
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p -> k) is distinct from 'number' then
    return d;
  end if;
  return least(hi, greatest(lo, round((p ->> k)::numeric)::int));
exception when others then
  return d;
end;
$$;

create or replace function private.bool_setting(p jsonb, k text, d boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> k) = 'boolean' then (p ->> k)::boolean else d end;
$$;

create or replace function private.default_settings()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'rounds', 10,
    'duration_seconds', 20,
    'read_seconds', 3,
    'discussion_seconds', 60,
    'submission_seconds', 180,
    'leaderboard', 'after_reveal',
    'teams', 0,
    'speed_bonus', true,
    'max_players', 150,
    'allow_late_join', true,
    'auto_reveal', true,
    'live_results', true,
    'shuffle', false,
    'use_player_submissions', true,
    'max_attempts', 3,
    'scoring', jsonb_build_object(
      'correct', 100,
      'lie_guess', 100,
      'participation', 20,
      'challenge_winner', 50,
      'speed_bonus_max', 50,
      'clue_bonus', 25,
      'creativity_max', 50
    )
  );
$$;

-- Merge built-in defaults <- mode defaults <- host input, clamping every value.
create or replace function private.normalize_settings(p_mode_defaults jsonb, p_input jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  d   jsonb := private.default_settings() || coalesce(p_mode_defaults, '{}'::jsonb);
  i   jsonb := coalesce(p_input, '{}'::jsonb);
  ds  jsonb;
  isc jsonb;
  v_lb text;
  v_teams int;
begin
  ds  := (private.default_settings() -> 'scoring') || coalesce(p_mode_defaults -> 'scoring', '{}'::jsonb);
  isc := case when jsonb_typeof(i -> 'scoring') = 'object' then i -> 'scoring' else '{}'::jsonb end;

  v_lb := case when i ->> 'leaderboard' in ('always', 'after_reveal', 'end') then i ->> 'leaderboard'
               else coalesce(d ->> 'leaderboard', 'after_reveal') end;
  v_teams := private.int_setting(i, 'teams', 0, 4, private.int_setting(d, 'teams', 0, 4, 0));
  if v_teams = 1 then v_teams := 0; end if;

  return jsonb_build_object(
    'rounds',                 private.int_setting(i, 'rounds', 1, 30, private.int_setting(d, 'rounds', 1, 30, 10)),
    'duration_seconds',       private.int_setting(i, 'duration_seconds', 5, 180, private.int_setting(d, 'duration_seconds', 5, 180, 20)),
    'read_seconds',           private.int_setting(i, 'read_seconds', 0, 10, private.int_setting(d, 'read_seconds', 0, 10, 3)),
    'discussion_seconds',     private.int_setting(i, 'discussion_seconds', 15, 600, private.int_setting(d, 'discussion_seconds', 15, 600, 60)),
    'submission_seconds',     private.int_setting(i, 'submission_seconds', 30, 900, private.int_setting(d, 'submission_seconds', 30, 900, 180)),
    'leaderboard',            v_lb,
    'teams',                  v_teams,
    'speed_bonus',            private.bool_setting(i, 'speed_bonus', private.bool_setting(d, 'speed_bonus', true)),
    'max_players',            private.int_setting(i, 'max_players', 2, 200, private.int_setting(d, 'max_players', 2, 200, 150)),
    'allow_late_join',        private.bool_setting(i, 'allow_late_join', private.bool_setting(d, 'allow_late_join', true)),
    'auto_reveal',            private.bool_setting(i, 'auto_reveal', private.bool_setting(d, 'auto_reveal', true)),
    'live_results',           private.bool_setting(i, 'live_results', private.bool_setting(d, 'live_results', true)),
    'shuffle',                private.bool_setting(i, 'shuffle', private.bool_setting(d, 'shuffle', false)),
    'use_player_submissions', private.bool_setting(i, 'use_player_submissions', private.bool_setting(d, 'use_player_submissions', true)),
    'max_attempts',           private.int_setting(i, 'max_attempts', 1, 5, private.int_setting(d, 'max_attempts', 1, 5, 3)),
    'scoring', jsonb_build_object(
      'correct',          private.int_setting(isc, 'correct', 0, 500, private.int_setting(ds, 'correct', 0, 500, 100)),
      'lie_guess',        private.int_setting(isc, 'lie_guess', 0, 500, private.int_setting(ds, 'lie_guess', 0, 500, 100)),
      'participation',    private.int_setting(isc, 'participation', 0, 200, private.int_setting(ds, 'participation', 0, 200, 20)),
      'challenge_winner', private.int_setting(isc, 'challenge_winner', 0, 500, private.int_setting(ds, 'challenge_winner', 0, 500, 50)),
      'speed_bonus_max',  private.int_setting(isc, 'speed_bonus_max', 0, 200, private.int_setting(ds, 'speed_bonus_max', 0, 200, 50)),
      'clue_bonus',       private.int_setting(isc, 'clue_bonus', 0, 100, private.int_setting(ds, 'clue_bonus', 0, 100, 25)),
      'creativity_max',   private.int_setting(isc, 'creativity_max', 0, 100, private.int_setting(ds, 'creativity_max', 0, 100, 50))
    )
  );
end;
$$;

-- 6-character PIN from a 32-symbol alphabet (no 0/O/1/I). 32 divides 256,
-- so the modulo is unbiased. 32^6 ≈ 1.07 billion combinations.
create or replace function private.generate_pin()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(6);
  v_pin text := '';
begin
  for i in 0..5 loop
    v_pin := v_pin || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_pin;
end;
$$;

create or replace function private.client_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_headers json;
  v_ip text;
begin
  v_headers := nullif(current_setting('request.headers', true), '')::json;
  v_ip := btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'cf-connecting-ip', ''), ',', 1));
  return coalesce(nullif(v_ip, ''), 'unknown');
exception when others then
  return 'unknown';
end;
$$;

-- Fixed-window rate limiter. Returns true when the caller is over the limit.
create or replace function private.rate_limited(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into private.rate_limits (key, window_start, hits)
  values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = private.rate_limits.hits + 1
  returning hits into v_hits;

  if random() < 0.01 then
    delete from private.rate_limits where window_start < now() - interval '1 hour';
  end if;
  return v_hits > p_max;
end;
$$;

create or replace function private.valid_avatar(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p = any (array[
    'fox', 'owl', 'panda', 'tiger', 'octopus', 'unicorn', 'frog', 'koala',
    'penguin', 'lion', 'monkey', 'dragon', 'robot', 'alien', 'cat', 'dog',
    'bear', 'rabbit', 'whale', 'dino'
  ]);
$$;

-- Returns a cleaned nickname or NULL when it is not acceptable.
-- Unicode letters (any script) are allowed; markup-ish symbols are not.
create or replace function private.clean_nickname(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text;
  v_flat text;
begin
  v := regexp_replace(coalesce(p, ''), '[[:cntrl:]]', '', 'g');
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  if char_length(v) < 2 or char_length(v) > 20 then
    return null;
  end if;
  if v ~ '[<>{}\[\]\\/@#$%^&*=+|~`"]' or v !~ '[[:alnum:]]' then
    return null;
  end if;
  v_flat := lower(regexp_replace(v, '[^[:alnum:]]', '', 'g'));
  if v_flat ~ '(fuck|shit|bitch|cunt|nigg|fag|rape|nazi|whore|slut|dick|pussy|asshole|bastard|chutiya|madarchod|bhenchod)' then
    return null;
  end if;
  return v;
end;
$$;

create or replace function private.normalize_answer(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
           btrim(regexp_replace(lower(coalesce(p, '')), '[^[:alnum:]]+', ' ', 'g')),
           '^(the|a|an) ', ''));
$$;

-- Lenient text matching for Who Am I / Guess the Emoji:
-- case/punctuation/article-insensitive, accepts aliases, tolerates small typos.
create or replace function private.answer_matches(p_guess text, p_answer jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_guess text := private.normalize_answer(p_guess);
  v_candidate text;
  v_tolerance int;
begin
  if v_guess = '' then
    return false;
  end if;
  for v_candidate in
    select private.normalize_answer(x)
    from (
      select p_answer ->> 'answer' as x
      union all
      select jsonb_array_elements_text(coalesce(p_answer -> 'accept', '[]'::jsonb))
    ) t
  loop
    continue when v_candidate is null or v_candidate = '';
    if v_guess = v_candidate or replace(v_guess, ' ', '') = replace(v_candidate, ' ', '') then
      return true;
    end if;
    v_tolerance := case when char_length(v_candidate) >= 10 then 2
                        when char_length(v_candidate) >= 5 then 1
                        else 0 end;
    if v_tolerance > 0
       and extensions.levenshtein(left(v_guess, 255), left(v_candidate, 255)) <= v_tolerance then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- -----------------------------------------------------------------------------
-- Authorisation helpers
-- -----------------------------------------------------------------------------
create or replace function private.auth_player(p_session_id uuid, p_player_id uuid, p_token text)
returns public.players
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.players;
begin
  if p_token is null or char_length(p_token) <> 48 then
    raise exception 'not_a_player' using errcode = '42501';
  end if;
  select * into v from public.players where id = p_player_id and session_id = p_session_id;
  if not found or v.token_hash <> extensions.digest(p_token, 'sha256') then
    raise exception 'not_a_player' using errcode = '42501';
  end if;
  if v.is_removed then
    raise exception 'player_removed' using errcode = '42501';
  end if;
  if v.last_seen_at < now() - interval '15 seconds' then
    update public.players set last_seen_at = now() where id = v.id;
  end if;
  return v;
end;
$$;

-- Locks the session row and verifies the caller is its host.
create or replace function private.lock_host_session(p_session_id uuid)
returns public.sessions
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v public.sessions;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v from public.sessions where id = p_session_id for no key update;
  if not found or v.host_id <> auth.uid() then
    raise exception 'not_session_host' using errcode = '42501';
  end if;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Round content helpers
-- -----------------------------------------------------------------------------
create or replace function private.visible_clue_count(r public.rounds, p_now timestamptz)
returns int
language plpgsql
stable
set search_path = ''
as $$
declare
  v_n int := coalesce(jsonb_array_length(r.content -> 'clues'), 0);
  v_step numeric;
begin
  if v_n = 0 then
    return 0;
  end if;
  if r.status in ('revealed', 'completed') then
    return v_n;
  end if;
  if r.opens_at is null or p_now < r.opens_at then
    return 1;
  end if;
  v_step := r.duration_seconds::numeric / v_n;
  return least(v_n, 1 + floor(extract(epoch from (p_now - r.opens_at)) / v_step)::int);
end;
$$;

-- Public view of a round's content. Who Am I clues are released progressively
-- by the server clock — unreleased clues are never sent to clients.
create or replace function private.visible_content(r public.rounds, p_engine text, p_now timestamptz)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_n int;
  v_visible int;
  v_step numeric;
begin
  if p_engine <> 'clues' or r.kind <> 'question' then
    return r.content;
  end if;
  v_n := jsonb_array_length(r.content -> 'clues');
  v_visible := private.visible_clue_count(r, p_now);
  v_step := r.duration_seconds::numeric / greatest(v_n, 1);
  return (r.content - 'clues') || jsonb_build_object(
    'clues', coalesce((
      select jsonb_agg(c.value order by c.ord)
      from jsonb_array_elements(r.content -> 'clues') with ordinality as c(value, ord)
      where c.ord <= v_visible), '[]'::jsonb),
    'clue_count', v_n,
    'next_clue_at', case
      when v_visible < v_n and r.opens_at is not null
        then r.opens_at + make_interval(secs => (v_step * v_visible)::double precision)
    end
  );
end;
$$;

create or replace function private.leaderboard(p_session_id uuid, p_limit int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.entry order by t.rk, t.joined), '[]'::jsonb)
  from (
    select
      jsonb_build_object(
        'player_id', p.id,
        'nickname', p.nickname,
        'avatar', p.avatar,
        'team', p.team,
        'score', p.score,
        'rank', rank() over (order by p.score desc)
      ) as entry,
      rank() over (order by p.score desc) as rk,
      p.joined_at as joined
    from public.players p
    where p.session_id = p_session_id and not p.is_removed
    order by p.score desc, p.joined_at
    limit p_limit
  ) t;
$$;

create or replace function private.team_standings(p_session_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) = 0 then null
              else jsonb_agg(jsonb_build_object('team', t.team, 'score', t.total, 'players', t.n, 'rank', t.rk) order by t.rk, t.team)
         end
  from (
    select team, sum(score)::int as total, count(*)::int as n, rank() over (order by sum(score) desc) as rk
    from public.players
    where session_id = p_session_id and not is_removed and team is not null
    group by team
  ) t;
$$;

-- -----------------------------------------------------------------------------
-- Round building / opening
-- -----------------------------------------------------------------------------
create or replace function private.build_rounds(p_session_id uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  v_engine text;
  v_limit int;
  v_shuffle boolean;
  v_duration int;
  v_discussion int;
  v_count int := 0;
begin
  select * into s from public.sessions where id = p_session_id;
  select engine into v_engine from public.game_modes where id = s.mode_id;
  v_limit := (s.settings ->> 'rounds')::int;
  v_shuffle := (s.settings ->> 'shuffle')::boolean;
  v_duration := (s.settings ->> 'duration_seconds')::int;
  v_discussion := (s.settings ->> 'discussion_seconds')::int;

  delete from public.rounds where session_id = s.id and status = 'pending';

  -- Two Truths and a Lie: one round per player submission (random order).
  if v_engine = 'lie' and (s.settings ->> 'use_player_submissions')::boolean then
    insert into public.rounds (session_id, round_index, kind, author_player_id, content, answer_key, duration_seconds)
    select s.id, row_number() over (order by t.ord), 'question', t.player_id,
           jsonb_build_object('statements', t.statements),
           jsonb_build_object('lie_index', t.lie_index),
           v_duration
    from (
      select sub.player_id, sub.statements, sub.lie_index, random() as ord
      from public.submissions sub
      join public.players p on p.id = sub.player_id and not p.is_removed
      where sub.session_id = s.id
      order by ord
      limit 30
    ) t;
    get diagnostics v_count = row_count;
  end if;

  -- Everything else (and the Two Truths fallback): rounds from the pack.
  if v_count = 0 then
    insert into public.rounds (session_id, round_index, kind, question_id, content, answer_key, explanation, duration_seconds)
    select s.id, row_number() over (order by t.ord), t.kind, t.id, t.content, t.answer, t.explanation,
           case when t.kind = 'discussion' then v_discussion else v_duration end
    from (
      select q.*, case when v_shuffle then random() else q.position::double precision end as ord
      from public.questions q
      where q.pack_id = s.pack_id
      order by ord, q.created_at
      limit v_limit
    ) t;
    get diagnostics v_count = row_count;
  end if;

  update public.sessions set round_count = v_count where id = s.id;
  return v_count;
end;
$$;

create or replace function private.open_round(p_session_id uuid, p_round_id uuid, p_read_seconds int)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_read int := greatest(0, coalesce(p_read_seconds, 0));
begin
  update public.rounds
  set status   = case when v_read = 0 then 'voting'::public.round_status else 'active'::public.round_status end,
      opens_at = now() + make_interval(secs => v_read),
      ends_at  = now() + make_interval(secs => v_read + duration_seconds)
  where id = p_round_id and session_id = p_session_id;

  update public.sessions set current_round_id = p_round_id, phase = 'rounds' where id = p_session_id;
end;
$$;

-- Caller must hold the session lock.
create or replace function private.begin_rounds(p_session_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_settings jsonb;
  v_first uuid;
begin
  if private.build_rounds(p_session_id) = 0 then
    raise exception 'no_questions' using errcode = '22023';
  end if;
  select settings into v_settings from public.sessions where id = p_session_id;
  select id into v_first from public.rounds where session_id = p_session_id and round_index = 1;

  update public.sessions
  set status = 'in_progress', phase = 'rounds',
      started_at = coalesce(started_at, now()), submissions_deadline = null
  where id = p_session_id;

  -- At least a 3 second "get ready" before the first round.
  perform private.open_round(p_session_id, v_first, greatest((v_settings ->> 'read_seconds')::int, 3));
end;
$$;

-- -----------------------------------------------------------------------------
-- Scoring (one function, one branch per engine). Idempotent: only acts on a
-- round that is still open, and the scores ledger has a unique key per
-- (player, round, reason).
-- -----------------------------------------------------------------------------
create or replace function private.reveal_round(p_round_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r public.rounds;
  s public.sessions;
  v_engine text;
  sc jsonb;
  v_part int;
  v_correct_pts int;
  v_lie_pts int;
  v_challenge int;
  v_speed_max int;
  v_clue_bonus int;
  v_speed boolean;
  v_results jsonb;
  v_total int;
  v_a int;
  v_b int;
  v_correct int;
  v_correct_count int;
  v_lie int;
  v_fooled int;
  v_author jsonb;
  v_counts jsonb;
  v_n int;
begin
  select * into r from public.rounds where id = p_round_id for no key update;
  if not found or r.status not in ('active', 'voting') then
    return;
  end if;
  select * into s from public.sessions where id = r.session_id;
  select engine into v_engine from public.game_modes where id = s.mode_id;

  sc            := coalesce(s.settings -> 'scoring', '{}'::jsonb);
  v_part        := coalesce((sc ->> 'participation')::int, 20);
  v_correct_pts := coalesce((sc ->> 'correct')::int, 100);
  v_lie_pts     := coalesce((sc ->> 'lie_guess')::int, 100);
  v_challenge   := coalesce((sc ->> 'challenge_winner')::int, 50);
  v_speed_max   := coalesce((sc ->> 'speed_bonus_max')::int, 50);
  v_clue_bonus  := coalesce((sc ->> 'clue_bonus')::int, 25);
  v_speed       := coalesce((s.settings ->> 'speed_bonus')::boolean, true);

  if r.kind = 'discussion' then
    v_results := jsonb_build_object('type', 'discussion', 'reveal', r.answer_key -> 'reveal');

  elsif v_engine = 'poll' then
    -- Would You Rather / This or That: participation only. Choosing the
    -- majority is never rewarded.
    select count(*) filter (where choice = 'a'), count(*) filter (where choice = 'b'), count(*)
    into v_a, v_b, v_total
    from public.votes where round_id = r.id;

    if v_part > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, v.player_id, r.id, v_part, 'participation'
      from public.votes v where v.round_id = r.id
      on conflict do nothing;
    end if;

    v_results := jsonb_build_object(
      'type', 'poll',
      'counts', jsonb_build_object('a', v_a, 'b', v_b),
      'total', v_total,
      'percent', jsonb_build_object(
        'a', case when v_total > 0 then round(100.0 * v_a / v_total) else 0 end,
        'b', case when v_total > 0 then 100 - round(100.0 * v_a / v_total) else 0 end),
      'majority', case when v_a > v_b then 'a' when v_b > v_a then 'b' else 'tie' end
    );

  elsif v_engine = 'lie' then
    v_lie := (r.answer_key ->> 'lie_index')::int;
    select jsonb_build_object(
             '0', count(*) filter (where choice = '0'),
             '1', count(*) filter (where choice = '1'),
             '2', count(*) filter (where choice = '2')),
           count(*),
           count(*) filter (where choice <> v_lie::text)
    into v_counts, v_total, v_fooled
    from public.votes where round_id = r.id;

    if v_lie_pts > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, v.player_id, r.id, v_lie_pts, 'lie_guess'
      from public.votes v where v.round_id = r.id and v.choice = v_lie::text
      on conflict do nothing;
    end if;
    if v_part > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, v.player_id, r.id, v_part, 'participation'
      from public.votes v where v.round_id = r.id and v.choice <> v_lie::text
      on conflict do nothing;
      if r.author_player_id is not null then
        insert into public.scores (session_id, player_id, round_id, points, reason)
        values (r.session_id, r.author_player_id, r.id, v_part, 'participation')
        on conflict do nothing;
      end if;
    end if;
    -- The author wins the challenge when their lie fooled at least half the room.
    if r.author_player_id is not null and v_total > 0 and v_fooled * 2 >= v_total and v_challenge > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason, note)
      values (r.session_id, r.author_player_id, r.id, v_challenge, 'challenge_winner', 'Fooled the room')
      on conflict do nothing;
    end if;

    select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar)
    into v_author from public.players p where p.id = r.author_player_id;

    v_results := jsonb_build_object(
      'type', 'lie', 'counts', v_counts, 'total', v_total, 'lie_index', v_lie,
      'fooled', v_fooled, 'correct_count', v_total - v_fooled, 'author', v_author);

  elsif v_engine = 'quiz' then
    v_correct := (r.answer_key ->> 'correct')::int;
    v_n := jsonb_array_length(r.content -> 'options');

    update public.responses
    set is_correct = ((answer ->> 'choice')::int = v_correct)
    where round_id = r.id;

    if v_correct_pts > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, x.player_id, r.id, v_correct_pts, 'correct'
      from public.responses x where x.round_id = r.id and x.is_correct
      on conflict do nothing;
    end if;
    if v_speed and v_speed_max > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, t.player_id, r.id, t.pts, 'speed'
      from (
        select x.player_id,
               greatest(0, round(v_speed_max * (1 - least(1.0, coalesce(x.response_ms, 0)::numeric / (r.duration_seconds * 1000)))))::int as pts
        from public.responses x where x.round_id = r.id and x.is_correct
      ) t
      where t.pts > 0
      on conflict do nothing;
    end if;

    select coalesce(jsonb_object_agg(g.i::text, (
             select count(*) from public.responses x
             where x.round_id = r.id and (x.answer ->> 'choice')::int = g.i)), '{}'::jsonb)
    into v_counts
    from generate_series(0, v_n - 1) as g(i);
    select count(*), count(*) filter (where is_correct)
    into v_total, v_correct_count
    from public.responses where round_id = r.id;

    v_results := jsonb_build_object(
      'type', 'quiz', 'counts', v_counts, 'total', v_total,
      'correct', v_correct, 'correct_count', v_correct_count);

  else
    -- clues (Who Am I) / guess (Guess the Emoji). Correctness was decided on
    -- submission; points are only granted now.
    if v_correct_pts > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, x.player_id, r.id, v_correct_pts, 'correct'
      from public.responses x where x.round_id = r.id and x.is_correct
      on conflict do nothing;
    end if;

    if v_engine = 'clues' and v_clue_bonus > 0 then
      -- Bonus for every clue that was still hidden when the player got it right.
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, t.player_id, r.id, t.pts, 'clue_bonus'
      from (
        select x.player_id,
               v_clue_bonus * greatest(0, jsonb_array_length(r.content -> 'clues') - coalesce((x.answer ->> 'clues_seen')::int, 0)) as pts
        from public.responses x where x.round_id = r.id and x.is_correct
      ) t
      where t.pts > 0
      on conflict do nothing;
    elsif v_engine = 'guess' and v_speed and v_speed_max > 0 then
      insert into public.scores (session_id, player_id, round_id, points, reason)
      select r.session_id, t.player_id, r.id, t.pts, 'speed'
      from (
        select x.player_id,
               greatest(0, round(v_speed_max * (1 - least(1.0, coalesce(x.response_ms, 0)::numeric / (r.duration_seconds * 1000)))))::int as pts
        from public.responses x where x.round_id = r.id and x.is_correct
      ) t
      where t.pts > 0
      on conflict do nothing;
    end if;

    select count(*), count(*) filter (where is_correct)
    into v_total, v_correct_count
    from public.responses where round_id = r.id;

    v_results := jsonb_build_object(
      'type', v_engine, 'answer', r.answer_key ->> 'answer',
      'total', v_total, 'correct_count', v_correct_count);
  end if;

  v_results := v_results || jsonb_build_object('explanation', r.explanation);

  update public.rounds
  set status = 'revealed', revealed_at = now(), results = v_results
  where id = r.id;
end;
$$;

-- Reveal from the clock (sync) path: take the session lock first, re-check.
create or replace function private.reveal_round_locked(p_session_id uuid, p_round_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  select * into s from public.sessions where id = p_session_id for no key update;
  if s.status = 'in_progress' and s.current_round_id = p_round_id then
    perform private.reveal_round(p_round_id);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- End of game: awards, stats, results snapshot
-- -----------------------------------------------------------------------------
create or replace function private.award(p_key text, p_title text, p_emoji text, p_description text,
                                         p_player_id uuid, p_nickname text, p_avatar text, p_value text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'key', p_key, 'title', p_title, 'emoji', p_emoji, 'description', p_description,
    'player', jsonb_build_object('id', p_player_id, 'nickname', p_nickname, 'avatar', p_avatar),
    'value', p_value);
$$;

create or replace function private.compute_awards(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb := '[]'::jsonb;
  rec record;
begin
  -- Speed Demon: fastest average correct answer.
  select p.id, p.nickname, p.avatar, avg(x.response_ms) as val into rec
  from public.responses x join public.players p on p.id = x.player_id
  where x.session_id = p_session_id and x.is_correct and not p.is_removed
  group by p.id order by avg(x.response_ms), p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('speed_demon', 'Speed Demon', '⚡', 'Fastest correct answers',
      rec.id, rec.nickname, rec.avatar, round(rec.val / 1000.0, 1) || 's average'));
  end if;

  -- Lie Detector: most lies spotted.
  select p.id, p.nickname, p.avatar, count(*) as val into rec
  from public.scores sc join public.players p on p.id = sc.player_id
  where sc.session_id = p_session_id and sc.reason = 'lie_guess' and not p.is_removed
  group by p.id order by count(*) desc, p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('lie_detector', 'Lie Detector', '🕵️', 'Spotted the most lies',
      rec.id, rec.nickname, rec.avatar, rec.val || ' lies spotted'));
  end if;

  -- Master of Deception: fooled the room most often.
  select p.id, p.nickname, p.avatar, count(*) as val into rec
  from public.scores sc join public.players p on p.id = sc.player_id
  where sc.session_id = p_session_id and sc.reason = 'challenge_winner' and not p.is_removed
  group by p.id order by count(*) desc, p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('master_of_deception', 'Master of Deception', '🎭', 'Fooled the room',
      rec.id, rec.nickname, rec.avatar, rec.val || ' rooms fooled'));
  end if;

  -- Free Spirit: most often in the minority.
  select p.id, p.nickname, p.avatar, count(*) as val into rec
  from public.votes vt
  join public.rounds rd on rd.id = vt.round_id
  join public.players p on p.id = vt.player_id
  where vt.session_id = p_session_id and rd.results ->> 'type' = 'poll'
    and rd.results ->> 'majority' in ('a', 'b') and vt.choice <> rd.results ->> 'majority'
    and not p.is_removed
  group by p.id order by count(*) desc, p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('free_spirit', 'Free Spirit', '🦄', 'Most often in the minority',
      rec.id, rec.nickname, rec.avatar, rec.val || ' bold picks'));
  end if;

  -- Crowd Whisperer: most in sync with the group.
  select p.id, p.nickname, p.avatar, count(*) as val into rec
  from public.votes vt
  join public.rounds rd on rd.id = vt.round_id
  join public.players p on p.id = vt.player_id
  where vt.session_id = p_session_id and rd.results ->> 'type' = 'poll'
    and vt.choice = rd.results ->> 'majority'
    and not p.is_removed
  group by p.id having count(*) >= 2 order by count(*) desc, p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('crowd_whisperer', 'Crowd Whisperer', '🫶', 'Most in sync with the group',
      rec.id, rec.nickname, rec.avatar, rec.val || ' matches'));
  end if;

  -- Most Creative: host-awarded bonus.
  select p.id, p.nickname, p.avatar, sum(sc.points) as val into rec
  from public.scores sc join public.players p on p.id = sc.player_id
  where sc.session_id = p_session_id and sc.reason = 'creativity' and not p.is_removed
  group by p.id order by sum(sc.points) desc, p.joined_at limit 1;
  if found then
    v := v || jsonb_build_array(private.award('most_creative', 'Most Creative', '🎨', 'Picked by the host',
      rec.id, rec.nickname, rec.avatar, '+' || rec.val || ' bonus'));
  end if;

  return v;
end;
$$;

create or replace function private.compute_stats(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_players int;
  v_rounds int;
  v_question_rounds int;
  v_answers int;
  v_points int;
begin
  select count(*) into v_players from public.players where session_id = p_session_id and not is_removed;
  select count(*), count(*) filter (where kind = 'question')
  into v_rounds, v_question_rounds
  from public.rounds where session_id = p_session_id and status in ('revealed', 'completed');
  select (select count(*) from public.votes where session_id = p_session_id)
       + (select count(*) from public.responses where session_id = p_session_id)
  into v_answers;
  select coalesce(sum(points), 0) into v_points from public.scores where session_id = p_session_id;

  return jsonb_build_object(
    'players', v_players,
    'rounds_played', v_rounds,
    'answers', v_answers,
    'points_awarded', v_points,
    'participation_rate', case when v_players > 0 and v_question_rounds > 0
      then least(100, round(100.0 * v_answers / (v_players * v_question_rounds))) else 0 end
  );
end;
$$;

create or replace function private.finalize_session(p_session_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  v_winner uuid;
begin
  select * into s from public.sessions where id = p_session_id for no key update;
  if not found or s.status = 'completed' then
    return;
  end if;
  if s.current_round_id is not null then
    perform private.reveal_round(s.current_round_id); -- no-op unless still open
  end if;
  update public.rounds set status = 'completed' where session_id = s.id and status = 'revealed';
  update public.sessions
  set status = 'completed', phase = 'final', ended_at = now(), end_reason = p_reason, paused_at = null
  where id = s.id;

  select id into v_winner from public.players
  where session_id = s.id and not is_removed and score > 0
  order by score desc, joined_at limit 1;

  insert into public.session_results (session_id, winner_player_id, standings, team_standings, awards, stats, completed_at)
  values (s.id, v_winner, private.leaderboard(s.id, 500), private.team_standings(s.id),
          private.compute_awards(s.id), private.compute_stats(s.id), now())
  on conflict (session_id) do update
  set winner_player_id = excluded.winner_player_id, standings = excluded.standings,
      team_standings = excluded.team_standings, awards = excluded.awards,
      stats = excluded.stats, completed_at = excluded.completed_at;
end;
$$;

-- -----------------------------------------------------------------------------
-- Clock: lazy, idempotent time-based transitions.
-- -----------------------------------------------------------------------------
create or replace function private.sync_session(p_session_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  r public.rounds;
  v_engine text;
  v_answered int;
  v_eligible int;
  v_max_attempts int;
begin
  select * into s from public.sessions where id = p_session_id;
  if not found or s.status = 'completed' then
    return;
  end if;

  if s.expires_at < now() then
    perform private.finalize_session(s.id, 'expired');
    return;
  end if;

  if s.status <> 'in_progress' then
    return;
  end if;

  if s.phase = 'submissions' then
    if s.submissions_deadline is not null and now() >= s.submissions_deadline then
      select * into s from public.sessions where id = p_session_id for no key update;
      if s.status = 'in_progress' and s.phase = 'submissions'
         and s.submissions_deadline is not null and now() >= s.submissions_deadline then
        begin
          perform private.begin_rounds(s.id);
        exception when others then
          -- Nothing to play yet: wait for the host instead of failing reads.
          update public.sessions set submissions_deadline = null where id = s.id;
        end;
      end if;
    end if;
    return;
  end if;

  if s.current_round_id is null then
    return;
  end if;
  select * into r from public.rounds where id = s.current_round_id;
  if r.status not in ('active', 'voting') then
    return;
  end if;

  if now() >= r.ends_at then
    perform private.reveal_round_locked(s.id, r.id);
    return;
  end if;

  if now() >= r.opens_at then
    if r.status = 'active' then
      update public.rounds set status = 'voting' where id = r.id and status = 'active';
    end if;

    -- Everyone has answered: reveal early.
    if r.kind = 'question' and coalesce((s.settings ->> 'auto_reveal')::boolean, true) then
      select engine into v_engine from public.game_modes where id = s.mode_id;
      v_max_attempts := coalesce((s.settings ->> 'max_attempts')::int, 3);
      select count(*) into v_eligible
      from public.players
      where session_id = s.id and not is_removed
        and (r.author_player_id is null or id <> r.author_player_id);
      if v_engine in ('poll', 'lie') then
        select count(*) into v_answered from public.votes where round_id = r.id;
      elsif v_engine = 'quiz' then
        select count(*) into v_answered from public.responses where round_id = r.id;
      else
        select count(*) into v_answered from public.responses
        where round_id = r.id and (is_correct or attempts >= v_max_attempts);
      end if;
      if v_eligible > 0 and v_answered >= v_eligible then
        perform private.reveal_round_locked(s.id, r.id);
      end if;
    end if;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- State views
-- -----------------------------------------------------------------------------
create or replace function private.session_view(p_session_id uuid, p_player_id uuid, p_is_host boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  m public.game_modes;
  r public.rounds;
  p public.players;
  v_now timestamptz := now();
  v_eff_now timestamptz;
  v_round jsonb;
  v_status text;
  v_revealed boolean := false;
  v_answered int;
  v_eligible int;
  v_my jsonb;
  v_live jsonb;
  v_lb_visible boolean;
  v_max_attempts int;
begin
  select * into s from public.sessions where id = p_session_id;
  select * into m from public.game_modes where id = s.mode_id;
  if p_player_id is not null then
    select * into p from public.players where id = p_player_id;
  end if;
  v_eff_now := case when s.status = 'paused' and s.paused_at is not null then s.paused_at else v_now end;
  v_max_attempts := coalesce((s.settings ->> 'max_attempts')::int, 3);

  if s.current_round_id is not null then
    select * into r from public.rounds where id = s.current_round_id;
  end if;

  if r.id is not null then
    v_status := case when r.status = 'active' and r.opens_at is not null and v_eff_now >= r.opens_at
                     then 'voting' else r.status::text end;
    v_revealed := r.status in ('revealed', 'completed');

    if m.engine in ('poll', 'lie') then
      select count(*) into v_answered from public.votes where round_id = r.id;
    else
      select count(*) into v_answered from public.responses where round_id = r.id;
    end if;
    select count(*) into v_eligible
    from public.players
    where session_id = s.id and not is_removed
      and (r.author_player_id is null or id <> r.author_player_id);

    v_round := jsonb_build_object(
      'id', r.id,
      'index', r.round_index,
      'kind', r.kind,
      'status', v_status,
      'duration_seconds', r.duration_seconds,
      'opens_at', r.opens_at,
      'ends_at', r.ends_at,
      'revealed_at', r.revealed_at,
      'content', private.visible_content(r, m.engine, v_eff_now),
      'answered_count', v_answered,
      'eligible_count', v_eligible,
      'max_attempts', v_max_attempts,
      'is_mine', coalesce(p.id is not null and r.author_player_id = p.id, false)
    );

    if m.engine = 'poll' and r.kind = 'question'
       and (p_is_host or v_revealed or coalesce((s.settings ->> 'live_results')::boolean, true)) then
      select jsonb_build_object('a', count(*) filter (where choice = 'a'), 'b', count(*) filter (where choice = 'b'))
      into v_live from public.votes where round_id = r.id;
      v_round := v_round || jsonb_build_object('live_counts', v_live);
    end if;

    if p.id is not null then
      if m.engine in ('poll', 'lie') then
        select jsonb_build_object('choice', v.choice) into v_my
        from public.votes v where v.round_id = r.id and v.player_id = p.id;
      else
        select jsonb_build_object(
                 'answer', x.answer,
                 'attempts', x.attempts,
                 -- Quiz correctness is secret until reveal; guessing games
                 -- tell the player immediately so they can try again.
                 'is_correct', case when m.engine in ('clues', 'guess') or v_revealed then x.is_correct end)
        into v_my
        from public.responses x where x.round_id = r.id and x.player_id = p.id;
      end if;
      v_round := v_round || jsonb_build_object('mine', v_my);
    end if;

    if v_revealed then
      v_round := v_round || jsonb_build_object('results', r.results);
      if p.id is not null then
        v_round := v_round || jsonb_build_object('my_points', (
          select coalesce(sum(points), 0) from public.scores where round_id = r.id and player_id = p.id));
      end if;
    end if;

    if p_is_host then
      v_round := v_round || jsonb_build_object('answer_key', r.answer_key, 'explanation', r.explanation);
    end if;
  end if;

  v_lb_visible := p_is_host
    or s.status = 'completed'
    or s.settings ->> 'leaderboard' = 'always'
    or (s.settings ->> 'leaderboard' = 'after_reveal' and v_revealed);

  return jsonb_build_object(
    'server_now', v_now,
    'role', case when p_is_host then 'host' else 'player' end,
    'session', jsonb_build_object(
      'id', s.id,
      'title', s.title,
      'pin', s.pin,
      'status', s.status,
      'phase', s.phase,
      'mode', jsonb_build_object('id', m.id, 'name', m.name, 'engine', m.engine),
      'settings', s.settings,
      'round_count', s.round_count,
      'rounds_done', (select count(*) from public.rounds where session_id = s.id and status in ('revealed', 'completed')),
      'submissions_deadline', s.submissions_deadline,
      'submission_count', case when m.engine = 'lie' then (select count(*) from public.submissions where session_id = s.id) end,
      'paused_at', s.paused_at,
      'started_at', s.started_at,
      'ended_at', s.ended_at,
      'end_reason', s.end_reason,
      'expires_at', s.expires_at,
      'player_count', (select count(*) from public.players where session_id = s.id and not is_removed)
    ),
    'round', v_round,
    'me', case when p.id is null then null else jsonb_build_object(
      'id', p.id,
      'nickname', p.nickname,
      'avatar', p.avatar,
      'team', p.team,
      'score', p.score,
      'rank', case when v_lb_visible then (
        select 1 + count(*) from public.players o
        where o.session_id = s.id and not o.is_removed and o.score > p.score) end,
      'submission', case when m.engine = 'lie' then (
        select jsonb_build_object('statements', sub.statements, 'lie_index', sub.lie_index)
        from public.submissions sub where sub.session_id = s.id and sub.player_id = p.id) end
    ) end,
    'leaderboard', case when v_lb_visible then private.leaderboard(s.id, case when p_is_host then 500 else 10 end) end,
    'teams', case when v_lb_visible then private.team_standings(s.id) end,
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', pl.id, 'nickname', pl.nickname, 'avatar', pl.avatar, 'team', pl.team,
               'score', case when p_is_host then pl.score end,
               'last_seen_at', case when p_is_host then pl.last_seen_at end,
               'submitted', case when p_is_host and m.engine = 'lie' and s.phase = 'submissions'
                                 then exists (select 1 from public.submissions sub where sub.player_id = pl.id) end
             ) order by pl.joined_at), '[]'::jsonb)
      from (select * from public.players
            where session_id = s.id and not is_removed
            order by joined_at limit 200) pl
    ),
    'rounds', case when p_is_host then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', rd.id, 'index', rd.round_index, 'kind', rd.kind, 'status', rd.status) order by rd.round_index), '[]'::jsonb)
      from public.rounds rd where rd.session_id = s.id) end
  );
end;
$$;

-- =============================================================================
-- PUBLIC RPCs
-- =============================================================================

create or replace function public.server_time()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;

-- -----------------------------------------------------------------------------
-- Player RPCs (anon or authenticated; identity = player id + secret token)
-- -----------------------------------------------------------------------------
create or replace function public.lookup_pin(p_pin text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pin text := upper(regexp_replace(coalesce(p_pin, ''), '[^A-Za-z0-9]', '', 'g'));
  s public.sessions;
  m public.game_modes;
begin
  if private.rate_limited('pin:' || private.client_ip(), 40, 60) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if v_pin !~ '^[A-HJ-NP-Z2-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  select * into s from public.sessions where pin = v_pin and status <> 'completed';
  if not found then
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
  -- Generous enough for a classroom behind one NAT, strict enough to stop floods.
  if private.rate_limited('join:' || v_ip, 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if v_pin !~ '^[A-HJ-NP-Z2-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;

  select * into s from public.sessions where pin = v_pin and status <> 'completed';
  if not found then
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

create or replace function public.get_player_state(p_session_id uuid, p_player_id uuid, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.auth_player(p_session_id, p_player_id, p_token);
  perform private.sync_session(p_session_id);
  return private.session_view(p_session_id, p_player_id, false);
end;
$$;

create or replace function public.leave_session(p_session_id uuid, p_player_id uuid, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.auth_player(p_session_id, p_player_id, p_token);
  update public.players set is_removed = true where id = p_player_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Would You Rather / This or That ('a' | 'b') and Two Truths and a Lie ('0'..'2').
create or replace function public.submit_vote(
  p_session_id uuid, p_player_id uuid, p_token text, p_round_id uuid, p_choice text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.players;
  s public.sessions;
  r public.rounds;
  v_engine text;
  v_ms int;
  v_inserted int;
begin
  p := private.auth_player(p_session_id, p_player_id, p_token);

  select * into s from public.sessions where id = p_session_id;
  if s.status = 'paused' then
    raise exception 'session_paused' using errcode = 'P0001';
  elsif s.status <> 'in_progress' then
    raise exception 'session_not_running' using errcode = 'P0001';
  end if;

  -- FOR SHARE serialises with reveal (which takes FOR NO KEY UPDATE) so a vote
  -- can never land in a round that has already been scored.
  select * into r from public.rounds where id = p_round_id and session_id = p_session_id for share;
  if not found then
    raise exception 'round_not_found' using errcode = 'P0001';
  end if;
  if r.id is distinct from s.current_round_id or r.status not in ('active', 'voting') then
    raise exception 'round_closed' using errcode = 'P0001';
  end if;
  if r.kind <> 'question' then
    raise exception 'not_accepting_answers' using errcode = 'P0001';
  end if;
  if now() < r.opens_at then
    raise exception 'round_not_open' using errcode = 'P0001';
  end if;
  if now() > r.ends_at + interval '1 second' then
    raise exception 'time_up' using errcode = 'P0001';
  end if;

  select engine into v_engine from public.game_modes where id = s.mode_id;
  if v_engine = 'poll' then
    if p_choice not in ('a', 'b') then
      raise exception 'invalid_choice' using errcode = '22023';
    end if;
  elsif v_engine = 'lie' then
    if p_choice not in ('0', '1', '2') then
      raise exception 'invalid_choice' using errcode = '22023';
    end if;
    if r.author_player_id = p.id then
      raise exception 'cannot_vote_own' using errcode = 'P0001';
    end if;
  else
    raise exception 'wrong_answer_type' using errcode = '22023';
  end if;

  v_ms := greatest(0, (extract(epoch from (now() - r.opens_at)) * 1000)::int);
  insert into public.votes (round_id, session_id, player_id, choice, response_ms)
  values (r.id, s.id, p.id, p_choice, v_ms)
  on conflict (round_id, player_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_answered' using errcode = '23505';
  end if;

  return jsonb_build_object('ok', true, 'choice', p_choice);
end;
$$;

-- Rapid Fire ({"choice": n}), Who Am I / Guess the Emoji ({"guess": "..."}).
create or replace function public.submit_answer(
  p_session_id uuid, p_player_id uuid, p_token text, p_round_id uuid, p_answer jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.players;
  s public.sessions;
  r public.rounds;
  v_engine text;
  v_ms int;
  v_choice int;
  v_guess text;
  v_ok boolean;
  v_max int;
  v_attempts int;
  v_is_correct boolean;
  v_existing public.responses;
begin
  p := private.auth_player(p_session_id, p_player_id, p_token);

  select * into s from public.sessions where id = p_session_id;
  if s.status = 'paused' then
    raise exception 'session_paused' using errcode = 'P0001';
  elsif s.status <> 'in_progress' then
    raise exception 'session_not_running' using errcode = 'P0001';
  end if;

  select * into r from public.rounds where id = p_round_id and session_id = p_session_id for share;
  if not found then
    raise exception 'round_not_found' using errcode = 'P0001';
  end if;
  if r.id is distinct from s.current_round_id or r.status not in ('active', 'voting') then
    raise exception 'round_closed' using errcode = 'P0001';
  end if;
  if r.kind <> 'question' then
    raise exception 'not_accepting_answers' using errcode = 'P0001';
  end if;
  if now() < r.opens_at then
    raise exception 'round_not_open' using errcode = 'P0001';
  end if;
  if now() > r.ends_at + interval '1 second' then
    raise exception 'time_up' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_answer) is distinct from 'object' then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;

  select engine into v_engine from public.game_modes where id = s.mode_id;
  v_ms := greatest(0, (extract(epoch from (now() - r.opens_at)) * 1000)::int);

  if v_engine = 'quiz' then
    if jsonb_typeof(p_answer -> 'choice') is distinct from 'number' then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;
    v_choice := (p_answer ->> 'choice')::int;
    if v_choice < 0 or v_choice >= jsonb_array_length(r.content -> 'options') then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;
    insert into public.responses (round_id, session_id, player_id, answer, response_ms)
    values (r.id, s.id, p.id, jsonb_build_object('choice', v_choice), v_ms)
    on conflict (round_id, player_id) do nothing;
    if not found then
      raise exception 'already_answered' using errcode = '23505';
    end if;
    -- Correctness stays secret until reveal.
    return jsonb_build_object('ok', true, 'choice', v_choice);

  elsif v_engine in ('clues', 'guess') then
    if jsonb_typeof(p_answer -> 'guess') is distinct from 'string' then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;
    v_guess := btrim(regexp_replace(p_answer ->> 'guess', '[[:cntrl:]]', '', 'g'));
    if char_length(v_guess) < 1 or char_length(v_guess) > 80 then
      raise exception 'invalid_answer' using errcode = '22023';
    end if;
    v_max := coalesce((s.settings ->> 'max_attempts')::int, 3);
    v_ok := private.answer_matches(v_guess, r.answer_key);

    select * into v_existing from public.responses
    where round_id = r.id and player_id = p.id for update;
    if found then
      if v_existing.is_correct then
        raise exception 'already_answered' using errcode = '23505';
      end if;
      if v_existing.attempts >= v_max then
        raise exception 'no_attempts_left' using errcode = 'P0001';
      end if;
      update public.responses
      set answer = jsonb_build_object('guess', v_guess, 'clues_seen', private.visible_clue_count(r, now())),
          attempts = attempts + 1, is_correct = v_ok, response_ms = v_ms
      where id = v_existing.id
      returning attempts, is_correct into v_attempts, v_is_correct;
    else
      insert into public.responses (round_id, session_id, player_id, answer, is_correct, response_ms)
      values (r.id, s.id, p.id,
              jsonb_build_object('guess', v_guess, 'clues_seen', private.visible_clue_count(r, now())),
              v_ok, v_ms)
      on conflict (round_id, player_id) do nothing
      returning attempts, is_correct into v_attempts, v_is_correct;
      if v_attempts is null then
        -- A concurrent request from the same player won the race.
        raise exception 'already_answered' using errcode = '23505';
      end if;
    end if;
    return jsonb_build_object('ok', true, 'correct', v_is_correct, 'attempts_left', greatest(0, v_max - v_attempts));

  else
    raise exception 'wrong_answer_type' using errcode = '22023';
  end if;
end;
$$;

-- Two Truths and a Lie: write (or edit) your three statements before the deadline.
create or replace function public.submit_statements(
  p_session_id uuid, p_player_id uuid, p_token text, p_statements jsonb, p_lie_index int)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.players;
  s public.sessions;
  v_clean jsonb;
begin
  p := private.auth_player(p_session_id, p_player_id, p_token);
  select * into s from public.sessions where id = p_session_id;
  if s.status <> 'in_progress' or s.phase <> 'submissions' then
    raise exception 'submissions_closed' using errcode = 'P0001';
  end if;
  if s.submissions_deadline is not null and now() > s.submissions_deadline + interval '2 seconds' then
    raise exception 'time_up' using errcode = 'P0001';
  end if;
  if p_lie_index is null or p_lie_index not between 0 and 2 then
    raise exception 'invalid_answer' using errcode = '22023';
  end if;
  if jsonb_typeof(p_statements) is distinct from 'array' or jsonb_array_length(p_statements) <> 3 then
    raise exception 'invalid_statements' using errcode = '22023';
  end if;

  select jsonb_agg(btrim(regexp_replace(e.value #>> '{}', '[[:cntrl:]]', '', 'g')) order by e.ord)
  into v_clean
  from jsonb_array_elements(p_statements) with ordinality as e(value, ord);
  perform private.require_text_array(jsonb_build_object('statements', v_clean), 'statements', 3, 3, 3, 160);
  if (select count(distinct lower(x)) from jsonb_array_elements_text(v_clean) x) < 3 then
    raise exception 'invalid_statements' using errcode = '22023';
  end if;

  insert into public.submissions (session_id, player_id, statements, lie_index)
  values (s.id, p.id, v_clean, p_lie_index)
  on conflict (session_id, player_id) do update
  set statements = excluded.statements, lie_index = excluded.lie_index, created_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Host RPCs (authenticated; every one verifies auth.uid() = sessions.host_id)
-- -----------------------------------------------------------------------------
create or replace function public.create_session(
  p_mode_id text, p_pack_id uuid, p_title text default null, p_settings jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  m public.game_modes;
  pk public.game_packs;
  v_settings jsonb;
  v_title text;
  v_pin text;
  v_id uuid;
  v_questions int;
  v_open int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if private.rate_limited('create:' || v_uid::text, 30, 3600) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select * into m from public.game_modes where id = p_mode_id and is_enabled;
  if not found then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;
  select * into pk from public.game_packs where id = p_pack_id and (owner_id is null or owner_id = v_uid);
  if not found or pk.mode_id <> m.id then
    raise exception 'invalid_pack' using errcode = '22023';
  end if;
  select count(*) into v_questions from public.questions where pack_id = pk.id;
  if v_questions = 0 and m.engine <> 'lie' then
    raise exception 'pack_empty' using errcode = '22023';
  end if;
  select count(*) into v_open from public.sessions where host_id = v_uid and status <> 'completed';
  if v_open >= 10 then
    raise exception 'too_many_open_sessions' using errcode = 'P0001';
  end if;

  v_settings := private.normalize_settings(m.default_settings, p_settings);
  v_title := coalesce(nullif(left(btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g')), 80), ''), pk.title);

  for i in 1..12 loop
    v_pin := private.generate_pin();
    begin
      insert into public.sessions (host_id, mode_id, pack_id, title, pin, settings)
      values (v_uid, m.id, pk.id, v_title, v_pin, v_settings)
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_id := null;
    end;
  end loop;
  if v_id is null then
    raise exception 'pin_generation_failed' using errcode = 'P0001';
  end if;

  return jsonb_build_object('session_id', v_id, 'pin', v_pin);
end;
$$;

create or replace function public.get_host_state(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_host uuid;
begin
  select host_id into v_host from public.sessions where id = p_session_id;
  if auth.uid() is null or v_host is distinct from auth.uid() then
    raise exception 'not_session_host' using errcode = '42501';
  end if;
  perform private.sync_session(p_session_id);
  return private.session_view(p_session_id, null, true);
end;
$$;

create or replace function public.open_lobby(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  if s.status = 'created' then
    update public.sessions set status = 'waiting' where id = s.id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.start_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  v_engine text;
begin
  s := private.lock_host_session(p_session_id);
  if s.status not in ('created', 'waiting') then
    return jsonb_build_object('ok', true, 'already_started', true);
  end if;
  if s.expires_at < now() then
    raise exception 'session_expired' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.players where session_id = s.id and not is_removed) then
    raise exception 'no_players' using errcode = 'P0001';
  end if;

  select engine into v_engine from public.game_modes where id = s.mode_id;
  if v_engine = 'lie' and (s.settings ->> 'use_player_submissions')::boolean then
    update public.sessions
    set status = 'in_progress', phase = 'submissions', started_at = now(),
        submissions_deadline = now() + make_interval(secs => (s.settings ->> 'submission_seconds')::int)
    where id = s.id;
  else
    perform private.begin_rounds(s.id);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.close_submissions(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  if s.status <> 'in_progress' or s.phase <> 'submissions' then
    return jsonb_build_object('ok', true, 'stale', true);
  end if;
  perform private.begin_rounds(s.id);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.reveal_current_round(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  if s.status not in ('in_progress', 'paused') or s.current_round_id is null then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  perform private.reveal_round(s.current_round_id);
  return jsonb_build_object('ok', true);
end;
$$;

-- p_expected_round_id makes "Next" idempotent: a double click cannot skip a round.
create or replace function public.next_round(p_session_id uuid, p_expected_round_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  r public.rounds;
  v_next uuid;
begin
  s := private.lock_host_session(p_session_id);
  if s.status <> 'in_progress' or s.phase <> 'rounds' then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  if p_expected_round_id is not null and s.current_round_id is distinct from p_expected_round_id then
    return jsonb_build_object('ok', true, 'stale', true);
  end if;

  if s.current_round_id is not null then
    select * into r from public.rounds where id = s.current_round_id;
    if r.status in ('active', 'voting') then
      perform private.reveal_round(r.id);
    end if;
    update public.rounds set status = 'completed' where id = r.id;
  end if;

  select id into v_next from public.rounds
  where session_id = s.id and status = 'pending'
  order by round_index limit 1;

  if v_next is null then
    perform private.finalize_session(s.id, 'finished');
    return jsonb_build_object('ok', true, 'completed', true);
  end if;

  perform private.open_round(s.id, v_next, (s.settings ->> 'read_seconds')::int);
  return jsonb_build_object('ok', true, 'completed', false);
end;
$$;

create or replace function public.pause_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  if s.status = 'in_progress' then
    update public.sessions set status = 'paused', paused_at = now() where id = s.id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.resume_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  v_shift interval;
begin
  s := private.lock_host_session(p_session_id);
  if s.status <> 'paused' then
    return jsonb_build_object('ok', true, 'stale', true);
  end if;
  v_shift := now() - coalesce(s.paused_at, now());

  -- Deadlines were frozen while paused: shift them by the pause length.
  update public.rounds
  set opens_at = opens_at + v_shift, ends_at = ends_at + v_shift
  where id = s.current_round_id and status in ('active', 'voting');

  update public.sessions
  set status = 'in_progress', paused_at = null,
      submissions_deadline = case when phase = 'submissions' then submissions_deadline + v_shift else submissions_deadline end,
      expires_at = expires_at + v_shift
  where id = s.id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.end_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  if s.status = 'completed' then
    return jsonb_build_object('ok', true, 'stale', true);
  end if;
  perform private.finalize_session(s.id, case when s.status in ('created', 'waiting') then 'cancelled' else 'ended_by_host' end);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_player(p_session_id uuid, p_player_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
begin
  s := private.lock_host_session(p_session_id);
  update public.players set is_removed = true where id = p_player_id and session_id = s.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- Host-awarded creativity bonus (0..creativity_max), once per player per round.
create or replace function public.award_bonus(p_session_id uuid, p_player_id uuid, p_points int, p_note text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  v_max int;
  v_inserted int;
begin
  s := private.lock_host_session(p_session_id);
  if s.status not in ('in_progress', 'paused') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  v_max := coalesce((s.settings -> 'scoring' ->> 'creativity_max')::int, 50);
  if p_points is null or p_points < 1 or p_points > v_max then
    raise exception 'invalid_points' using errcode = '22023';
  end if;
  if not exists (select 1 from public.players where id = p_player_id and session_id = s.id and not is_removed) then
    raise exception 'player_not_found' using errcode = 'P0001';
  end if;

  insert into public.scores (session_id, player_id, round_id, points, reason, note)
  values (s.id, p_player_id, s.current_round_id, p_points, 'creativity',
          nullif(left(btrim(coalesce(p_note, '')), 80), ''))
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_awarded' using errcode = '23505';
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.get_host_dashboard(p_limit int default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'stats', jsonb_build_object(
      'sessions', (select count(*) from public.sessions where host_id = v_uid),
      'completed', (select count(*) from public.sessions where host_id = v_uid and status = 'completed' and end_reason in ('finished', 'ended_by_host')),
      'live', (select count(*) from public.sessions where host_id = v_uid and status in ('in_progress', 'paused')),
      'players', (select count(*) from public.players p join public.sessions s on s.id = p.session_id where s.host_id = v_uid),
      'answers', (select count(*) from public.votes v join public.sessions s on s.id = v.session_id where s.host_id = v_uid)
               + (select count(*) from public.responses x join public.sessions s on s.id = x.session_id where s.host_id = v_uid),
      'packs', (select count(*) from public.game_packs where owner_id = v_uid)
    ),
    'sessions', (
      select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb)
      from (
        select s.id, s.title, s.pin, s.status, s.phase, s.mode_id, m.name as mode_name,
               s.created_at, s.started_at, s.ended_at, s.end_reason, s.round_count,
               (select count(*) from public.players p where p.session_id = s.id and not p.is_removed) as players,
               (select jsonb_build_object('nickname', p.nickname, 'avatar', p.avatar, 'score', p.score)
                  from public.session_results sr join public.players p on p.id = sr.winner_player_id
                  where sr.session_id = s.id) as winner
        from public.sessions s join public.game_modes m on m.id = s.mode_id
        where s.host_id = v_uid
        order by s.created_at desc
        limit least(greatest(coalesce(p_limit, 50), 1), 200)
      ) t
    )
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Public read RPCs (anyone holding the session id — an unguessable UUID that
-- is only shared with participants). Only nicknames / avatars / scores.
-- -----------------------------------------------------------------------------
create or replace function public.get_leaderboard(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  m public.game_modes;
  r public.rounds;
  v_visible boolean;
begin
  perform private.sync_session(p_session_id);
  select * into s from public.sessions where id = p_session_id;
  if not found then
    raise exception 'session_not_found' using errcode = 'P0001';
  end if;
  select * into m from public.game_modes where id = s.mode_id;
  if s.current_round_id is not null then
    select * into r from public.rounds where id = s.current_round_id;
  end if;
  v_visible := s.host_id = auth.uid()
    or s.status = 'completed'
    or s.settings ->> 'leaderboard' = 'always'
    or (s.settings ->> 'leaderboard' = 'after_reveal' and r.status in ('revealed', 'completed'));
  v_visible := coalesce(v_visible, false);

  return jsonb_build_object(
    'server_now', now(),
    'session', jsonb_build_object(
      'id', s.id, 'title', s.title, 'status', s.status, 'phase', s.phase,
      'mode', jsonb_build_object('id', m.id, 'name', m.name, 'engine', m.engine),
      'leaderboard', s.settings ->> 'leaderboard', 'teams', (s.settings ->> 'teams')::int,
      'round_index', r.round_index, 'round_count', s.round_count,
      'player_count', (select count(*) from public.players where session_id = s.id and not is_removed)
    ),
    'visible', v_visible,
    'leaderboard', case when v_visible then private.leaderboard(s.id, 50) end,
    'teams', case when v_visible then private.team_standings(s.id) end
  );
end;
$$;

create or replace function public.get_session_results(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  m public.game_modes;
  sr public.session_results;
begin
  perform private.sync_session(p_session_id);
  select * into s from public.sessions where id = p_session_id;
  if not found then
    raise exception 'session_not_found' using errcode = 'P0001';
  end if;
  select * into m from public.game_modes where id = s.mode_id;
  select * into sr from public.session_results where session_id = s.id;

  return jsonb_build_object(
    'session', jsonb_build_object(
      'id', s.id, 'title', s.title, 'status', s.status, 'end_reason', s.end_reason,
      'started_at', s.started_at, 'ended_at', s.ended_at, 'teams', (s.settings ->> 'teams')::int,
      'mode', jsonb_build_object('id', m.id, 'name', m.name, 'engine', m.engine)
    ),
    'is_host', coalesce(s.host_id = auth.uid(), false),
    'ready', sr.session_id is not null,
    'winner_player_id', sr.winner_player_id,
    'standings', sr.standings,
    'team_standings', sr.team_standings,
    'awards', sr.awards,
    'stats', sr.stats
  );
end;
$$;

-- Copy a built-in (or own) pack into an editable pack owned by the caller.
create or replace function public.duplicate_pack(p_pack_id uuid)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  src public.game_packs;
  v_new uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into src from public.game_packs where id = p_pack_id; -- RLS: built-in or own
  if not found then
    raise exception 'invalid_pack' using errcode = '22023';
  end if;
  insert into public.game_packs (mode_id, owner_id, title, description, category, difficulty, cover_emoji)
  values (src.mode_id, auth.uid(), left(src.title || ' (copy)', 80), src.description, src.category, src.difficulty, src.cover_emoji)
  returning id into v_new;
  insert into public.questions (pack_id, position, kind, content, answer, explanation, difficulty, duration_seconds)
  select v_new, position, kind, content, answer, explanation, difficulty, duration_seconds
  from public.questions where pack_id = src.id;
  return v_new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Grants: nothing is executable unless listed here.
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function public.server_time() to anon, authenticated;
grant execute on function public.lookup_pin(text) to anon, authenticated;
grant execute on function public.join_session(text, text, text) to anon, authenticated;
grant execute on function public.get_player_state(uuid, uuid, text) to anon, authenticated;
grant execute on function public.leave_session(uuid, uuid, text) to anon, authenticated;
grant execute on function public.submit_vote(uuid, uuid, text, uuid, text) to anon, authenticated;
grant execute on function public.submit_answer(uuid, uuid, text, uuid, jsonb) to anon, authenticated;
grant execute on function public.submit_statements(uuid, uuid, text, jsonb, int) to anon, authenticated;
grant execute on function public.get_leaderboard(uuid) to anon, authenticated;
grant execute on function public.get_session_results(uuid) to anon, authenticated;

grant execute on function public.create_session(text, uuid, text, jsonb) to authenticated;
grant execute on function public.get_host_state(uuid) to authenticated;
grant execute on function public.open_lobby(uuid) to authenticated;
grant execute on function public.start_session(uuid) to authenticated;
grant execute on function public.close_submissions(uuid) to authenticated;
grant execute on function public.reveal_current_round(uuid) to authenticated;
grant execute on function public.next_round(uuid, uuid) to authenticated;
grant execute on function public.pause_session(uuid) to authenticated;
grant execute on function public.resume_session(uuid) to authenticated;
grant execute on function public.end_session(uuid) to authenticated;
grant execute on function public.remove_player(uuid, uuid) to authenticated;
grant execute on function public.award_bonus(uuid, uuid, int, text) to authenticated;
grant execute on function public.get_host_dashboard(int) to authenticated;
grant execute on function public.duplicate_pack(uuid) to authenticated;
