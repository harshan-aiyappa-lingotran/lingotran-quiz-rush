-- =============================================================================
-- QuizRush — 200 players per game on the Supabase Free plan
--
-- Free Realtime allows 200 concurrent connections and 100 messages per second
-- per project, and a broadcast counts once for every client that receives it.
-- One update fanned out to 200 phones is already over the limit, so:
--
--   * Players never open a websocket. They call `poll_player_state` (a few
--     hundred bytes) about every 2 s and fetch the full state only when its
--     `version` changes.
--   * Hosts call `poll_host_state` about every second and keep a Realtime
--     subscription for the low-volume events: `state` (a handful per round)
--     and `players` (one per join or removal). The per-vote, per-answer and
--     per-submission broadcasts, which fired hundreds of times per round,
--     are removed.
--   * "Online" dots and "host offline" come from last-seen times kept in their
--     own tables, not from Realtime Presence.
--
-- It also removes a deadlock. auth_player used to update players.last_seen_at
-- before taking the session lock, while a reveal holding the session lock
-- updated the same player's score. Player rows are no longer written by
-- reads, and the lazy clock skips a session that another request is already
-- advancing instead of queueing behind it (lock order stays
-- session -> round -> players everywhere).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Presence: last-seen times, written at most every 15 s per member.
-- Nothing else locks these rows, so they can't take part in a lock cycle.
-- -----------------------------------------------------------------------------
create table private.player_presence (
  player_id  uuid primary key references public.players (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  seen_at    timestamptz not null default now()
);
create index player_presence_session_idx on private.player_presence (session_id);

create table private.host_presence (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  seen_at    timestamptz not null default now()
);

revoke all on private.player_presence, private.host_presence from public, anon, authenticated;

insert into private.player_presence (player_id, session_id, seen_at)
select id, session_id, last_seen_at from public.players
on conflict (player_id) do nothing;

create or replace function private.on_player_insert_presence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.player_presence (player_id, session_id) values (new.id, new.session_id)
  on conflict (player_id) do nothing;
  return null;
end;
$$;
create trigger players_presence
  after insert on public.players
  for each row execute function private.on_player_insert_presence();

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
  update private.player_presence set seen_at = now()
  where player_id = v.id and seen_at < now() - interval '15 seconds';
  if not found then
    insert into private.player_presence (player_id, session_id) values (v.id, v.session_id)
    on conflict (player_id) do nothing;
  end if;
  return v;
end;
$$;

-- Verifies the caller hosts the session (no lock) and records that the host
-- screen is open.
create or replace function private.auth_host(p_session_id uuid)
returns void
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
  update private.host_presence set seen_at = now()
  where session_id = p_session_id and seen_at < now() - interval '15 seconds';
  if not found then
    insert into private.host_presence (session_id) values (p_session_id)
    on conflict (session_id) do nothing;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Clock: lazy, idempotent time-based transitions.
-- Every transition takes the session lock first (session -> round -> players,
-- the same order as host actions). With hundreds of phones polling, a request
-- that finds the session already locked skips the transition: the request
-- holding the lock is doing it, and the next poll sees the result.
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
    select * into s from public.sessions where id = p_session_id for no key update skip locked;
    if found and s.status <> 'completed' then
      perform private.finalize_session(s.id, 'expired');
    end if;
    return;
  end if;

  if s.status <> 'in_progress' then
    return;
  end if;

  if s.phase = 'submissions' then
    if s.submissions_deadline is not null and now() >= s.submissions_deadline then
      select * into s from public.sessions where id = p_session_id for no key update skip locked;
      if found and s.status = 'in_progress' and s.phase = 'submissions'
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
    select * into s from public.sessions where id = p_session_id for no key update skip locked;
    if found then
      perform private.reveal_round_locked(s.id, r.id);
    end if;
    return;
  end if;

  if now() < r.opens_at then
    return;
  end if;

  -- Everyone has answered: reveal early. Counted without a lock first, so the
  -- usual "not yet" case costs two index counts.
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
      select * into s from public.sessions where id = p_session_id for no key update skip locked;
      if found then
        perform private.reveal_round_locked(s.id, r.id);
      end if;
      return;
    end if;
  end if;

  -- Record that answering has opened (the views already derive it from opens_at).
  if r.status = 'active' then
    select * into s from public.sessions where id = p_session_id for no key update skip locked;
    if found then
      update public.rounds set status = 'voting' where id = r.id and status = 'active';
    end if;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- State version: changes whenever a client must refetch the full state.
-- Counters that change on every answer (answered, live counts, submissions,
-- player count) are NOT part of a player's version; polls carry them directly.
-- Player join/leave and presence ARE part of the host's version (the host
-- screen lists everyone).
-- -----------------------------------------------------------------------------
create or replace function private.epoch(p timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select extract(epoch from p)::text;
$$;

create or replace function private.state_version(p_session_id uuid, p_player_id uuid, p_is_host boolean)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  r public.rounds;
  v_engine text;
  v_eff_now timestamptz;
  v_roster text;
  v_presence text;
  v_me text;
begin
  select * into s from public.sessions where id = p_session_id;
  if not found then
    return null;
  end if;
  select engine into v_engine from public.game_modes where id = s.mode_id;
  if s.current_round_id is not null then
    select * into r from public.rounds where id = s.current_round_id;
  end if;
  v_eff_now := case when s.status = 'paused' and s.paused_at is not null then s.paused_at else now() end;

  if p_is_host then
    select format('%s,%s,%s', count(*), coalesce(sum(score), 0), private.epoch(max(joined_at)))
    into v_roster
    from public.players where session_id = s.id and not is_removed;
    if v_engine = 'lie' and s.phase = 'submissions' then
      v_roster := v_roster || ',' || (select count(*) from public.submissions where session_id = s.id);
    end if;
    select md5(coalesce(string_agg(pp.player_id::text, ',' order by pp.player_id), ''))
    into v_presence
    from private.player_presence pp
    join public.players pl on pl.id = pp.player_id
    where pp.session_id = s.id and not pl.is_removed and pp.seen_at > now() - interval '45 seconds';
  else
    -- Any score change (a reveal or a host bonus) can reorder the leaderboard.
    select coalesce(sum(score), 0)::text into v_roster
    from public.players where session_id = s.id and not is_removed;
    select format('%s,%s', score, team) into v_me from public.players where id = p_player_id;
  end if;

  return md5(format('%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s',
    s.status, s.phase, private.epoch(s.updated_at), s.current_round_id,
    private.epoch(s.paused_at), private.epoch(s.submissions_deadline),
    r.id,
    case when r.status in ('active', 'voting') then 'open' else r.status::text end,
    private.epoch(r.opens_at), private.epoch(r.ends_at), private.epoch(r.revealed_at),
    case when v_engine = 'clues' and r.id is not null then private.visible_clue_count(r, v_eff_now) end,
    v_roster, v_presence, v_me));
end;
$$;

-- -----------------------------------------------------------------------------
-- Poll view: the small, frequent read.
-- -----------------------------------------------------------------------------
create or replace function private.poll_view(p_session_id uuid, p_player_id uuid, p_is_host boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.sessions;
  r public.rounds;
  v_engine text;
  v_revealed boolean := false;
  v_players int;
  v_answered int;
  v_eligible int;
  v_live jsonb;
begin
  select * into s from public.sessions where id = p_session_id;
  select engine into v_engine from public.game_modes where id = s.mode_id;
  select count(*) into v_players from public.players where session_id = s.id and not is_removed;

  if s.current_round_id is not null then
    select * into r from public.rounds where id = s.current_round_id;
    v_revealed := r.status in ('revealed', 'completed');
    if v_engine in ('poll', 'lie') then
      select count(*) into v_answered from public.votes where round_id = r.id;
    else
      select count(*) into v_answered from public.responses where round_id = r.id;
    end if;
    select count(*) into v_eligible
    from public.players
    where session_id = s.id and not is_removed
      and (r.author_player_id is null or id <> r.author_player_id);
    if v_engine = 'poll' and r.kind = 'question'
       and (p_is_host or v_revealed or coalesce((s.settings ->> 'live_results')::boolean, true)) then
      select jsonb_build_object('a', count(*) filter (where choice = 'a'), 'b', count(*) filter (where choice = 'b'))
      into v_live from public.votes where round_id = r.id;
    end if;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'server_now', now(),
    'version', private.state_version(s.id, p_player_id, p_is_host),
    'status', s.status,
    'player_count', v_players,
    'round_id', r.id,
    'answered_count', v_answered,
    'eligible_count', v_eligible,
    'live_counts', v_live,
    'submission_count', case when v_engine = 'lie' then (select count(*) from public.submissions where session_id = s.id) end,
    'host_online', case when not p_is_host then exists (
      select 1 from private.host_presence hp
      where hp.session_id = s.id and hp.seen_at > now() - interval '45 seconds') end,
    'online_count', case when p_is_host then (
      select count(*) from private.player_presence pp
      join public.players pl on pl.id = pp.player_id
      where pp.session_id = s.id and not pl.is_removed and pp.seen_at > now() - interval '45 seconds') end
  ));
end;
$$;

-- -----------------------------------------------------------------------------
-- Full state view (as before, plus: version, host_online, presence-based
-- online flags for the host, and a short roster for players).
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
    'version', private.state_version(s.id, p_player_id, p_is_host),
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
      'player_count', (select count(*) from public.players where session_id = s.id and not is_removed),
      'host_online', p_is_host or exists (
        select 1 from private.host_presence hp
        where hp.session_id = s.id and hp.seen_at > v_now - interval '45 seconds')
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
    -- Hosts get everyone (max_players is capped at 200) with presence; players
    -- get the 48 most recent arrivals, which is all the lobby shows.
    'players', case when p_is_host then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', pl.id, 'nickname', pl.nickname, 'avatar', pl.avatar, 'team', pl.team,
               'score', pl.score,
               'last_seen_at', pp.seen_at,
               'online', coalesce(pp.seen_at > v_now - interval '45 seconds', false),
               'submitted', case when m.engine = 'lie' and s.phase = 'submissions'
                                 then exists (select 1 from public.submissions sub where sub.player_id = pl.id) end
             ) order by pl.joined_at), '[]'::jsonb)
      from (select * from public.players
            where session_id = s.id and not is_removed
            order by joined_at limit 200) pl
      left join private.player_presence pp on pp.player_id = pl.id
    ) else (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', pl.id, 'nickname', pl.nickname, 'avatar', pl.avatar, 'team', pl.team
             ) order by pl.joined_at desc), '[]'::jsonb)
      from (select * from public.players
            where session_id = s.id and not is_removed
            order by joined_at desc limit 48) pl
    ) end,
    'rounds', case when p_is_host then (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', rd.id, 'index', rd.round_index, 'kind', rd.kind, 'status', rd.status) order by rd.round_index), '[]'::jsonb)
      from public.rounds rd where rd.session_id = s.id) end
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Public RPCs
-- -----------------------------------------------------------------------------
create or replace function public.get_host_state(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.auth_host(p_session_id);
  perform private.sync_session(p_session_id);
  return private.session_view(p_session_id, null, true);
end;
$$;

create or replace function public.poll_player_state(p_session_id uuid, p_player_id uuid, p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.auth_player(p_session_id, p_player_id, p_token);
  perform private.sync_session(p_session_id);
  return private.poll_view(p_session_id, p_player_id, false);
end;
$$;

create or replace function public.poll_host_state(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.auth_host(p_session_id);
  perform private.sync_session(p_session_id);
  return private.poll_view(p_session_id, null, true);
end;
$$;

grant execute on function public.poll_player_state(uuid, uuid, text) to anon, authenticated;
grant execute on function public.poll_host_state(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Realtime: keep the low-volume broadcasts (sessions, rounds, player joins).
-- -----------------------------------------------------------------------------
drop trigger if exists votes_broadcast on public.votes;
drop trigger if exists responses_broadcast on public.responses;
drop trigger if exists submissions_broadcast on public.submissions;
drop function if exists private.on_vote_insert();
drop function if exists private.on_response_change();
drop function if exists private.on_submission_change();
