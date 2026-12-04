-- =============================================================================
-- QuizRush — content validation, Row Level Security and grants
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Content validation (server-side input validation for every question,
-- including ones written directly through the Data API by hosts).
-- -----------------------------------------------------------------------------
create or replace function private.require_text(p_obj jsonb, p_key text, p_min int, p_max int)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text;
begin
  if p_obj is null or jsonb_typeof(p_obj -> p_key) is distinct from 'string' then
    raise exception 'invalid_content: "%" is required', p_key using errcode = '22023';
  end if;
  v := btrim(p_obj ->> p_key);
  if char_length(v) < p_min or char_length(v) > p_max then
    raise exception 'invalid_content: "%" must be % to % characters', p_key, p_min, p_max using errcode = '22023';
  end if;
end;
$$;

create or replace function private.optional_text(p_obj jsonb, p_key text, p_max int)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_obj ? p_key and jsonb_typeof(p_obj -> p_key) <> 'null' then
    perform private.require_text(p_obj, p_key, 0, p_max);
  end if;
end;
$$;

create or replace function private.require_text_array(p_obj jsonb, p_key text, p_min_len int, p_max_len int, p_min_chars int, p_max_chars int)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_len int;
  v_item jsonb;
begin
  if p_obj is null or jsonb_typeof(p_obj -> p_key) is distinct from 'array' then
    raise exception 'invalid_content: "%" must be a list', p_key using errcode = '22023';
  end if;
  v_len := jsonb_array_length(p_obj -> p_key);
  if v_len < p_min_len or v_len > p_max_len then
    raise exception 'invalid_content: "%" needs % to % items', p_key, p_min_len, p_max_len using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_obj -> p_key) loop
    if jsonb_typeof(v_item) <> 'string'
       or char_length(btrim(v_item #>> '{}')) < p_min_chars
       or char_length(btrim(v_item #>> '{}')) > p_max_chars then
      raise exception 'invalid_content: every item in "%" must be % to % characters', p_key, p_min_chars, p_max_chars using errcode = '22023';
    end if;
  end loop;
end;
$$;

create or replace function private.validate_content(p_engine text, p_kind text, p_content jsonb, p_answer jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_options int;
  v_correct int;
begin
  if jsonb_typeof(p_content) is distinct from 'object' or jsonb_typeof(p_answer) is distinct from 'object' then
    raise exception 'invalid_content: content and answer must be objects' using errcode = '22023';
  end if;
  if octet_length(p_content::text) > 4000 or octet_length(p_answer::text) > 2000 then
    raise exception 'invalid_content: content is too large' using errcode = '22023';
  end if;

  if p_kind = 'discussion' then
    perform private.require_text(p_content, 'prompt', 3, 400);
    perform private.optional_text(p_content, 'example', 400);
    perform private.optional_text(p_answer, 'reveal', 400);
    return;
  end if;

  case p_engine
    when 'poll' then
      perform private.optional_text(p_content, 'prompt', 160);
      perform private.require_text(p_content, 'option_a', 1, 120);
      perform private.require_text(p_content, 'option_b', 1, 120);
      perform private.optional_text(p_content, 'emoji_a', 16);
      perform private.optional_text(p_content, 'emoji_b', 16);

    when 'quiz' then
      perform private.require_text(p_content, 'prompt', 3, 300);
      perform private.require_text_array(p_content, 'options', 2, 4, 1, 100);
      perform private.optional_text(p_content, 'visual', 60);
      v_options := jsonb_array_length(p_content -> 'options');
      if jsonb_typeof(p_answer -> 'correct') is distinct from 'number' then
        raise exception 'invalid_content: answer.correct is required' using errcode = '22023';
      end if;
      v_correct := (p_answer ->> 'correct')::int;
      if v_correct < 0 or v_correct >= v_options then
        raise exception 'invalid_content: answer.correct is out of range' using errcode = '22023';
      end if;

    when 'lie' then
      perform private.require_text_array(p_content, 'statements', 3, 3, 3, 160);
      if jsonb_typeof(p_answer -> 'lie_index') is distinct from 'number'
         or (p_answer ->> 'lie_index')::int not between 0 and 2 then
        raise exception 'invalid_content: answer.lie_index must be 0, 1 or 2' using errcode = '22023';
      end if;

    when 'clues' then
      perform private.optional_text(p_content, 'category', 40);
      perform private.require_text_array(p_content, 'clues', 2, 6, 3, 200);
      perform private.require_text(p_answer, 'answer', 1, 80);
      if p_answer ? 'accept' then
        perform private.require_text_array(p_answer, 'accept', 0, 10, 1, 80);
      end if;

    when 'guess' then
      perform private.require_text(p_content, 'emojis', 1, 60);
      perform private.optional_text(p_content, 'category', 40);
      perform private.optional_text(p_content, 'hint', 120);
      perform private.require_text(p_answer, 'answer', 1, 80);
      if p_answer ? 'accept' then
        perform private.require_text_array(p_answer, 'accept', 0, 10, 1, 80);
      end if;

    else
      raise exception 'invalid_content: unknown engine %', p_engine using errcode = '22023';
  end case;
end;
$$;

create or replace function private.questions_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_engine text;
  v_count int;
begin
  select m.engine into v_engine
  from public.game_packs p join public.game_modes m on m.id = p.mode_id
  where p.id = new.pack_id;

  perform private.validate_content(v_engine, new.kind, new.content, new.answer);

  if tg_op = 'INSERT' then
    select count(*) into v_count from public.questions where pack_id = new.pack_id;
    if v_count >= 200 then
      raise exception 'limit_reached: a pack can hold at most 200 questions' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger questions_validate
  before insert or update on public.questions
  for each row execute function private.questions_before_write();

create or replace function private.packs_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if tg_op = 'UPDATE' then
    if new.mode_id is distinct from old.mode_id or new.owner_id is distinct from old.owner_id then
      raise exception 'invalid_content: a pack''s game mode and owner cannot change' using errcode = '22023';
    end if;
  elsif new.owner_id is not null then
    select count(*) into v_count from public.game_packs where owner_id = new.owner_id;
    if v_count >= 100 then
      raise exception 'limit_reached: you can create at most 100 packs' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger game_packs_validate
  before insert or update on public.game_packs
  for each row execute function private.packs_before_write();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.game_modes      enable row level security;
alter table public.game_packs      enable row level security;
alter table public.questions       enable row level security;
alter table public.sessions        enable row level security;
alter table public.players         enable row level security;
alter table public.rounds          enable row level security;
alter table public.submissions     enable row level security;
alter table public.responses       enable row level security;
alter table public.votes           enable row level security;
alter table public.scores          enable row level security;
alter table public.session_results enable row level security;

-- profiles: a host can read and edit only their own profile.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- game_modes: public catalogue.
create policy "game_modes: read all" on public.game_modes
  for select to anon, authenticated using (is_enabled);

-- game_packs: built-in packs readable by any host; own packs fully manageable.
create policy "game_packs: read built-in and own" on public.game_packs
  for select to authenticated using (owner_id is null or owner_id = (select auth.uid()));
create policy "game_packs: insert own" on public.game_packs
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "game_packs: update own" on public.game_packs
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "game_packs: delete own" on public.game_packs
  for delete to authenticated using (owner_id = (select auth.uid()));

-- questions: follow the pack. Answer keys are therefore only visible to hosts.
create policy "questions: read built-in and own" on public.questions
  for select to authenticated using (
    exists (select 1 from public.game_packs p
            where p.id = pack_id and (p.owner_id is null or p.owner_id = (select auth.uid())))
  );
create policy "questions: insert own" on public.questions
  for insert to authenticated with check (
    exists (select 1 from public.game_packs p where p.id = pack_id and p.owner_id = (select auth.uid()))
  );
create policy "questions: update own" on public.questions
  for update to authenticated
  using (exists (select 1 from public.game_packs p where p.id = pack_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.game_packs p where p.id = pack_id and p.owner_id = (select auth.uid())));
create policy "questions: delete own" on public.questions
  for delete to authenticated using (
    exists (select 1 from public.game_packs p where p.id = pack_id and p.owner_id = (select auth.uid()))
  );

-- Game tables: hosts can READ their own sessions' data (history, reports).
-- There are deliberately no INSERT/UPDATE/DELETE policies: every write goes
-- through SECURITY DEFINER RPCs that enforce the game rules.
create policy "sessions: host reads own" on public.sessions
  for select to authenticated using (host_id = (select auth.uid()));
create policy "players: host reads" on public.players
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "rounds: host reads" on public.rounds
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "submissions: host reads" on public.submissions
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "responses: host reads" on public.responses
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "votes: host reads" on public.votes
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "scores: host reads" on public.scores
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));
create policy "session_results: host reads" on public.session_results
  for select to authenticated using (exists (select 1 from public.sessions s where s.id = session_id and s.host_id = (select auth.uid())));

-- -----------------------------------------------------------------------------
-- Grants (explicit — do not rely on default "auto-expose" behaviour)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.game_modes to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.game_packs to authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select on public.sessions, public.players, public.rounds, public.submissions,
               public.responses, public.votes, public.scores, public.session_results
  to authenticated;

-- Hide token hashes even from the host.
revoke select on public.players from authenticated;
grant select (id, session_id, nickname, avatar, team, score, is_removed, joined_at, last_seen_at)
  on public.players to authenticated;

-- Nothing in the private schema is callable by API roles.
revoke all on all functions in schema private from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- New functions in public are NOT executable by default; each RPC is granted
-- explicitly in the engine migration.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
