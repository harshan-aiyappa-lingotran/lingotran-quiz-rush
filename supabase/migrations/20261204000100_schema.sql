-- =============================================================================
-- QuizRush — core schema
-- -----------------------------------------------------------------------------
-- Tables are relational; JSONB is only used for the game-mode-specific parts of
-- a question / round (prompt, options, clues...) and for computed snapshots
-- (round results, final standings).
--
-- Privacy model
--   * Players have no accounts. They authenticate to RPCs with a per-player
--     random token (only its SHA-256 hash is stored).
--   * Answer keys live in `questions.answer`, `rounds.answer_key` and
--     `submissions.lie_index`. None of these tables are readable by `anon`;
--     players only ever see data shaped by SECURITY DEFINER RPCs, which strip
--     answer keys until a round is revealed.
--   * All game writes go through RPCs (see 20261204000300_engine.sql).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists fuzzystrmatch with schema extensions;

-- Internal helpers live in a schema that is NOT exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.session_status as enum (
  'created',      -- created by host, lobby not opened yet
  'waiting',      -- lobby open, players joining
  'in_progress',  -- game running
  'paused',       -- host paused; deadlines frozen
  'completed'     -- finished (or ended / expired, see sessions.end_reason)
);

create type public.session_phase as enum (
  'lobby',        -- before start
  'submissions',  -- Two Truths and a Lie: players write statements
  'rounds',       -- playing rounds
  'final'         -- results
);

create type public.round_status as enum (
  'pending',      -- queued
  'active',       -- on screen, short "get ready" read period, answers not yet accepted
  'voting',       -- accepting votes / answers until ends_at
  'revealed',     -- answers locked, results + answer shown, points awarded
  'completed'     -- host moved on
);

-- -----------------------------------------------------------------------------
-- profiles (hosts)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (char_length(display_name) between 1 and 60),
  organization  text check (char_length(organization) <= 80),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- game_modes (catalogue, seeded)
-- -----------------------------------------------------------------------------
create table public.game_modes (
  id                text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name              text not null,
  tagline           text not null,
  description       text not null,
  -- Which server-side engine scores this mode. Adding a mode that reuses an
  -- engine is a single INSERT; a new engine needs a new scoring branch.
  engine            text not null check (engine in ('poll', 'lie', 'quiz', 'clues', 'guess')),
  priority          smallint not null default 1,
  default_settings  jsonb not null default '{}'::jsonb,
  is_enabled        boolean not null default true,
  sort_order        smallint not null default 0,
  created_at        timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- game_packs + questions (content)
-- -----------------------------------------------------------------------------
create table public.game_packs (
  id           uuid primary key default gen_random_uuid(),
  mode_id      text not null references public.game_modes (id) on delete restrict,
  owner_id     uuid references auth.users (id) on delete cascade, -- null = built-in pack
  title        text not null check (char_length(title) between 2 and 80),
  description  text not null default '' check (char_length(description) <= 280),
  category     text not null default 'General' check (char_length(category) between 1 and 40),
  difficulty   text not null default 'mixed' check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  cover_emoji  text not null default '🎲' check (char_length(cover_emoji) <= 16),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index game_packs_mode_idx  on public.game_packs (mode_id);
create index game_packs_owner_idx on public.game_packs (owner_id);

create table public.questions (
  id                uuid primary key default gen_random_uuid(),
  pack_id           uuid not null references public.game_packs (id) on delete cascade,
  position          integer not null default 0,
  kind              text not null default 'question' check (kind in ('question', 'discussion')),
  content           jsonb not null,                    -- public part (prompt, options, clues...)
  answer            jsonb not null default '{}'::jsonb, -- PRIVATE answer key
  explanation       text check (char_length(explanation) <= 400),
  difficulty        text check (difficulty in ('easy', 'medium', 'hard')),
  duration_seconds  smallint check (duration_seconds between 5 and 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index questions_pack_position_idx on public.questions (pack_id, position);

-- -----------------------------------------------------------------------------
-- sessions
-- -----------------------------------------------------------------------------
create table public.sessions (
  id                    uuid primary key default gen_random_uuid(),
  host_id               uuid not null references auth.users (id) on delete cascade,
  mode_id               text not null references public.game_modes (id),
  pack_id               uuid references public.game_packs (id) on delete set null,
  title                 text not null check (char_length(title) between 1 and 80),
  -- 6 chars, no ambiguous characters (0/O, 1/I).
  pin                   text not null check (pin ~ '^[A-HJ-NP-Z2-9]{6}$'),
  status                public.session_status not null default 'created',
  phase                 public.session_phase not null default 'lobby',
  settings              jsonb not null,
  current_round_id      uuid,
  round_count           smallint not null default 0,
  submissions_deadline  timestamptz,
  paused_at             timestamptz,
  started_at            timestamptz,
  ended_at              timestamptz,
  end_reason            text check (end_reason in ('finished', 'ended_by_host', 'cancelled', 'expired')),
  expires_at            timestamptz not null default (now() + interval '24 hours'),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
-- A PIN is unique among sessions that are still open.
create unique index sessions_open_pin_uidx on public.sessions (pin) where status <> 'completed';
create index sessions_host_created_idx on public.sessions (host_id, created_at desc);
create index sessions_status_expires_idx on public.sessions (status, expires_at);

-- -----------------------------------------------------------------------------
-- players (anonymous participants)
-- -----------------------------------------------------------------------------
create table public.players (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references public.sessions (id) on delete cascade,
  nickname      text not null check (char_length(nickname) between 2 and 20),
  nickname_key  text not null,
  avatar        text not null check (avatar ~ '^[a-z]{2,16}$'),
  team          smallint check (team between 1 and 4),
  token_hash    bytea not null,
  score         integer not null default 0,
  is_removed    boolean not null default false,
  joined_at     timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  unique (session_id, nickname_key)
);
create index players_session_score_idx on public.players (session_id, score desc);

-- -----------------------------------------------------------------------------
-- rounds
-- -----------------------------------------------------------------------------
create table public.rounds (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.sessions (id) on delete cascade,
  round_index        smallint not null check (round_index >= 1),
  kind               text not null default 'question' check (kind in ('question', 'discussion')),
  question_id        uuid references public.questions (id) on delete set null,
  author_player_id   uuid references public.players (id) on delete set null, -- Two Truths author
  content            jsonb not null,                    -- snapshot of public content
  answer_key         jsonb not null default '{}'::jsonb, -- PRIVATE until revealed
  explanation        text,                              -- PRIVATE until revealed
  status             public.round_status not null default 'pending',
  duration_seconds   smallint not null check (duration_seconds between 5 and 600),
  opens_at           timestamptz,
  ends_at            timestamptz,
  revealed_at        timestamptz,
  results            jsonb,                             -- public after reveal
  created_at         timestamptz not null default now(),
  unique (session_id, round_index)
);
create index rounds_session_status_idx on public.rounds (session_id, status);

alter table public.sessions
  add constraint sessions_current_round_fk
  foreign key (current_round_id) references public.rounds (id) on delete set null;

-- -----------------------------------------------------------------------------
-- submissions (Two Truths and a Lie statements — PRIVATE)
-- -----------------------------------------------------------------------------
create table public.submissions (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions (id) on delete cascade,
  player_id   uuid not null references public.players (id) on delete cascade,
  statements  jsonb not null check (jsonb_typeof(statements) = 'array' and jsonb_array_length(statements) = 3),
  lie_index   smallint not null check (lie_index between 0 and 2),
  created_at  timestamptz not null default now(),
  unique (session_id, player_id)
);

-- -----------------------------------------------------------------------------
-- responses (answers for quiz / clues / guess engines)
-- -----------------------------------------------------------------------------
create table public.responses (
  id           uuid primary key default gen_random_uuid(),
  round_id     uuid not null references public.rounds (id) on delete cascade,
  session_id   uuid not null references public.sessions (id) on delete cascade,
  player_id    uuid not null references public.players (id) on delete cascade,
  answer       jsonb not null,
  attempts     smallint not null default 1 check (attempts between 1 and 5),
  is_correct   boolean,
  response_ms  integer check (response_ms >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (round_id, player_id)
);
create index responses_session_idx on public.responses (session_id);

-- -----------------------------------------------------------------------------
-- votes (poll + lie engines)
-- -----------------------------------------------------------------------------
create table public.votes (
  id           uuid primary key default gen_random_uuid(),
  round_id     uuid not null references public.rounds (id) on delete cascade,
  session_id   uuid not null references public.sessions (id) on delete cascade,
  player_id    uuid not null references public.players (id) on delete cascade,
  choice       text not null check (choice ~ '^[a-z0-9]{1,8}$'),
  response_ms  integer check (response_ms >= 0),
  created_at   timestamptz not null default now(),
  unique (round_id, player_id)
);
create index votes_session_idx on public.votes (session_id);

-- -----------------------------------------------------------------------------
-- scores (append-only points ledger; players.score is a cached total)
-- -----------------------------------------------------------------------------
create table public.scores (
  id          bigint generated always as identity primary key,
  session_id  uuid not null references public.sessions (id) on delete cascade,
  player_id   uuid not null references public.players (id) on delete cascade,
  round_id    uuid references public.rounds (id) on delete cascade,
  points      integer not null check (points between 0 and 1000),
  reason      text not null check (reason in (
                'correct', 'speed', 'participation', 'lie_guess',
                'challenge_winner', 'creativity', 'clue_bonus')),
  note        text check (char_length(note) <= 80),
  created_at  timestamptz not null default now()
);
-- Points for a given reason can only be awarded once per player per round,
-- which makes scoring idempotent.
create unique index scores_once_per_round_uidx on public.scores
  (session_id, player_id, reason, coalesce(round_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index scores_round_idx on public.scores (round_id);

-- -----------------------------------------------------------------------------
-- session_results (final snapshot)
-- -----------------------------------------------------------------------------
create table public.session_results (
  session_id        uuid primary key references public.sessions (id) on delete cascade,
  winner_player_id  uuid references public.players (id) on delete set null,
  standings         jsonb not null,
  team_standings    jsonb,
  awards            jsonb not null default '[]'::jsonb,
  stats             jsonb not null default '{}'::jsonb,
  completed_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Rate limiting buckets (private, never exposed)
-- -----------------------------------------------------------------------------
create table private.rate_limits (
  key           text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (key, window_start)
);

-- -----------------------------------------------------------------------------
-- updated_at maintenance
-- -----------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch   before update on public.profiles   for each row execute function private.touch_updated_at();
create trigger game_packs_touch before update on public.game_packs for each row execute function private.touch_updated_at();
create trigger questions_touch  before update on public.questions  for each row execute function private.touch_updated_at();
create trigger sessions_touch   before update on public.sessions   for each row execute function private.touch_updated_at();
create trigger responses_touch  before update on public.responses  for each row execute function private.touch_updated_at();

-- Cached score total, maintained from the ledger.
create or replace function private.apply_score()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.players set score = score + new.points where id = new.player_id;
  return new;
end;
$$;
create trigger scores_apply after insert on public.scores for each row execute function private.apply_score();

-- Profile row for every new host account.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)), 60), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
