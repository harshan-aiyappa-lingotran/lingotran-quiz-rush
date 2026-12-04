-- =============================================================================
-- QuizRush — Realtime (Broadcast from Database)
-- -----------------------------------------------------------------------------
-- The database pushes small *signals* to the public channel
-- `quizrush:<session_id>`. Signals never contain secrets; they either carry
-- public counters (vote progress) or tell clients "state changed — refetch".
-- Clients always re-read authoritative state through RPCs, so a spoofed,
-- duplicated, delayed or lost message cannot corrupt the game: worst case it
-- causes one extra refetch. Clients also poll as a fallback.
--
-- Events:
--   state     session status/phase/round changed, round opened/revealed
--   players   someone joined / left / was removed
--   progress  answer/vote/submission counts for the current round
-- =============================================================================

create or replace function private.broadcast(p_session_id uuid, p_event text, p_payload jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('session_id', p_session_id, 'sent_at', now()),
    p_event,
    'quizrush:' || p_session_id::text,
    false -- public channel; payloads are non-sensitive hints
  );
exception when others then
  -- Realtime must never break gameplay; clients fall back to polling.
  raise warning 'quizrush broadcast failed: %', sqlerrm;
end;
$$;

-- sessions: lifecycle changes
create or replace function private.on_session_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.phase is distinct from old.phase
     or new.current_round_id is distinct from old.current_round_id
     or new.submissions_deadline is distinct from old.submissions_deadline
     or new.round_count is distinct from old.round_count then
    perform private.broadcast(new.id, 'state', jsonb_build_object(
      'status', new.status, 'phase', new.phase, 'round_id', new.current_round_id));
  end if;
  return null;
end;
$$;
create trigger sessions_broadcast
  after update on public.sessions
  for each row execute function private.on_session_change();

-- rounds: opened, re-timed (resume), revealed
create or replace function private.on_round_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.ends_at is distinct from old.ends_at then
    perform private.broadcast(new.session_id, 'state', jsonb_build_object(
      'round_id', new.id, 'round_status', new.status));
  end if;
  return null;
end;
$$;
create trigger rounds_broadcast
  after update on public.rounds
  for each row execute function private.on_round_change();

-- players: lobby / roster changes
create or replace function private.on_player_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.is_removed is distinct from old.is_removed then
    perform private.broadcast(new.session_id, 'players', jsonb_build_object(
      'player_count', (select count(*) from public.players where session_id = new.session_id and not is_removed),
      'player_id', new.id,
      'removed', new.is_removed));
  end if;
  return null;
end;
$$;
create trigger players_broadcast
  after insert or update of is_removed on public.players
  for each row execute function private.on_player_change();

-- votes: live vote progress. Poll-mode (Would You Rather / This or That) counts
-- are public by design; Two Truths counts are withheld until reveal.
create or replace function private.on_vote_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_engine text;
  v_live boolean;
  v_payload jsonb;
begin
  select m.engine, coalesce((s.settings ->> 'live_results')::boolean, true)
  into v_engine, v_live
  from public.sessions s join public.game_modes m on m.id = s.mode_id
  where s.id = new.session_id;

  select jsonb_build_object('round_id', new.round_id, 'answered', count(*))
         || case when v_engine = 'poll' and v_live then
              jsonb_build_object('counts', jsonb_build_object(
                'a', count(*) filter (where choice = 'a'),
                'b', count(*) filter (where choice = 'b')))
            else '{}'::jsonb end
  into v_payload
  from public.votes where round_id = new.round_id;

  perform private.broadcast(new.session_id, 'progress', v_payload);
  return null;
end;
$$;
create trigger votes_broadcast
  after insert on public.votes
  for each row execute function private.on_vote_insert();

create or replace function private.on_response_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.broadcast(new.session_id, 'progress', jsonb_build_object(
    'round_id', new.round_id,
    'answered', (select count(*) from public.responses where round_id = new.round_id)));
  return null;
end;
$$;
create trigger responses_broadcast
  after insert or update on public.responses
  for each row execute function private.on_response_change();

create or replace function private.on_submission_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.broadcast(new.session_id, 'progress', jsonb_build_object(
    'submissions', (select count(*) from public.submissions where session_id = new.session_id)));
  return null;
end;
$$;
create trigger submissions_broadcast
  after insert or update on public.submissions
  for each row execute function private.on_submission_change();

revoke execute on all functions in schema private from public, anon, authenticated;
