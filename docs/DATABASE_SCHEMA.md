# Database schema

Everything lives in one Supabase Postgres database. The migrations in `supabase/migrations/` are the
source of truth. This page summarises them.

## Migrations

Apply them in file-name order with `npm run db:push`.

| File | Contents |
|---|---|
| `20261204000100_schema.sql` | Enums, tables, `updated_at` triggers, the score ledger trigger, the new-user profile trigger |
| `20261204000200_security.sql` | Content validation, row-level security policies, table grants |
| `20261204000300_engine.sql` | Settings, PINs, rate limits, answer matching, scoring, awards, the lazy clock, and every RPC |
| `20261204000400_realtime.sql` | Broadcast triggers (`realtime.send` on `quizrush:<session_id>`) |
| `20261204000500_retention.sql` | `private.cleanup()` and the hourly pg_cron job |
| `20261204000600_seed_content.sql` | The 6 game modes and the 12 built-in packs (fixed UUIDs, safe to re-run) |

Migrations only move forward. To undo a change, add a new migration that reverses it.

## Schemas

| Schema | Exposed by the API | Contents |
|---|---|---|
| `public` | Yes (behind RLS and grants) | Tables and the RPC functions clients call |
| `private` | No | Engine helpers, scoring, broadcast and cleanup functions, `rate_limits` |

## Enums

| Enum | Values |
|---|---|
| `session_status` | `created` → `waiting` (lobby open) → `in_progress` ⇄ `paused` → `completed` |
| `session_phase` | `lobby` → `submissions` (Two Truths only) → `rounds` → `final` |
| `round_status` | `pending` → `active` (get ready) → `voting` (answers accepted) → `revealed` → `completed` |

`sessions.end_reason` records why a game completed: `finished`, `ended_by_host`, `cancelled` or `expired`.

## Tables

### Content

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `organization` | Created automatically on sign-up by `on_auth_user_created` |
| `game_modes` | `id` (slug), `name`, `engine` (`poll`, `lie`, `quiz`, `clues`, `guess`), `priority`, `default_settings`, `is_enabled`, `sort_order` | Seeded. Readable by everyone. |
| `game_packs` | `id`, `mode_id`, `owner_id` (null = built-in), `title`, `description`, `category`, `difficulty`, `cover_emoji` | Hosts read built-in packs and their own; they write only their own |
| `questions` | `id`, `pack_id`, `position`, `kind` (`question` or `discussion`), `content` (public), `answer` (**private** key), `explanation`, `difficulty`, `duration_seconds` | Validated by trigger for the pack's engine |

### Games

| Table | Key columns | Notes |
|---|---|---|
| `sessions` | `id`, `host_id`, `mode_id`, `pack_id`, `title`, `pin`, `status`, `phase`, `settings`, `current_round_id`, `round_count`, `submissions_deadline`, `paused_at`, `started_at`, `ended_at`, `end_reason`, `expires_at` (+24 h) | PIN format `^[A-HJ-NP-Z2-9]{6}$`, unique among sessions that haven't completed |
| `players` | `id`, `session_id`, `nickname`, `nickname_key` (unique per session), `avatar`, `team`, `token_hash`, `score`, `is_removed`, `joined_at`, `last_seen_at` | Hosts can read every column except `token_hash` and `nickname_key` |
| `rounds` | `id`, `session_id`, `round_index`, `kind`, `question_id`, `author_player_id` (Two Truths), `content`, `answer_key` (**private**), `explanation` (**private**), `status`, `duration_seconds`, `opens_at`, `ends_at`, `revealed_at`, `results` | A snapshot of each question, so editing a pack never changes a running game |
| `submissions` | `session_id`, `player_id` (unique pair), `statements` (3), `lie_index` (0–2) | Two Truths and a Lie |
| `votes` | `round_id`, `player_id` (unique pair), `choice`, `response_ms` | Poll and lie modes |
| `responses` | `round_id`, `player_id` (unique pair), `answer`, `attempts` (1–5), `is_correct`, `response_ms` | Quiz, clues and guess modes |
| `scores` | `session_id`, `player_id`, `round_id`, `points` (0–1000), `reason`, `note` | Points ledger. Reasons: `correct`, `speed`, `participation`, `lie_guess`, `challenge_winner`, `creativity`, `clue_bonus`. The `scores_apply` trigger adds each row to `players.score`. |
| `session_results` | `session_id`, `winner_player_id`, `standings`, `team_standings`, `awards`, `stats`, `completed_at` | Written once when a game completes |
| `private.rate_limits` | `key`, `window_start`, `hits` | Fixed-window counters |

Deleting a host user deletes their packs and sessions. Deleting a session cascades to its players,
rounds, submissions, votes, responses, scores and results.

## Row-level security and grants

| Table | `anon` | `authenticated` (host) |
|---|---|---|
| `game_modes` | read enabled modes | read enabled modes |
| `profiles` | — | read and update own |
| `game_packs`, `questions` | — | read built-in and own; insert, update and delete own |
| `sessions` | — | read own |
| `players`, `rounds`, `submissions`, `votes`, `responses`, `scores`, `session_results` | — | read rows of own sessions (`players` without `token_hash` or `nickname_key`) |

No client role can write to a game table directly. All game writes go through the functions below.

## RPC functions

Every function is `security definer` with `set search_path = ''`. Errors are raised as short codes,
for example `invalid_pin`, `round_closed` or `already_answered`. `src/data/errors.ts` maps them to friendly messages.

### Anyone (`anon` and `authenticated`)

| Function | Purpose |
|---|---|
| `server_time()` | The database clock, for client clock sync |
| `lookup_pin(p_pin)` | Checks a room code before joining. 40 per minute per IP. |
| `join_session(p_pin, p_nickname, p_avatar)` | Creates a player. Returns the player id and token. 60 per minute per IP. |
| `get_player_state(p_session_id, p_player_id, p_token)` | The player's view: session, current round, own answer and points, leaderboard when visible |
| `leave_session(p_session_id, p_player_id, p_token)` | Leaves the game |
| `submit_vote(…, p_round_id, p_choice)` | Poll modes (`a` or `b`) and Two Truths (`0`–`2`) |
| `submit_answer(…, p_round_id, p_answer)` | Rapid Fire `{ "choice": n }`; Who Am I and Emoji `{ "guess": "…" }` |
| `submit_statements(…, p_statements, p_lie_index)` | Two Truths: write or edit statements until the deadline |
| `get_leaderboard(p_session_id)` | Standings, with a `visible` flag that follows the leaderboard setting |
| `get_session_results(p_session_id)` | Final standings, awards and stats once the game has completed |

`…` stands for `p_session_id, p_player_id, p_token`.

### Signed-in hosts (`authenticated`)

| Function | Purpose |
|---|---|
| `create_session(p_mode_id, p_pack_id, p_title, p_settings)` | New game with a unique PIN. Settings are merged with the mode defaults and clamped. |
| `get_host_state(p_session_id)` | The host's view, including the roster and progress |
| `open_lobby`, `start_session`, `close_submissions` | Lobby and start; Two Truths submission window |
| `reveal_current_round`, `next_round(p_session_id, p_expected_round_id)` | Reveal now; move to the next round. A repeat call returns `stale`. |
| `pause_session`, `resume_session`, `end_session` | Pause, resume or end the game |
| `remove_player(p_session_id, p_player_id)` | Removes a player from the game |
| `award_bonus(p_session_id, p_player_id, p_points, p_note)` | Creativity bonus, once per player per round |
| `get_host_dashboard(p_limit)` | Recent games and stats |
| `duplicate_pack(p_pack_id)` | Copies a built-in pack (or your own) into your packs. Runs as `security invoker`. |

Host functions that take `p_session_id` reject anyone who isn't that session's host with `not_session_host`.

## Triggers

| Trigger | Table | What it does |
|---|---|---|
| `*_touch` | `profiles`, `game_packs`, `questions`, `sessions`, `responses` | Maintains `updated_at` |
| `scores_apply` | `scores` | Adds the points to `players.score` |
| `on_auth_user_created` | `auth.users` | Creates the host's `profiles` row |
| `questions_validate`, `game_packs_validate` | `questions`, `game_packs` | Validate content for the mode's engine. Errors read `invalid_content: <detail>`. |
| `sessions_broadcast`, `rounds_broadcast` | `sessions`, `rounds` | Broadcast `state` |
| `players_broadcast` | `players` | Broadcasts `players` on join or removal |
| `votes_broadcast`, `responses_broadcast`, `submissions_broadcast` | `votes`, `responses`, `submissions` | Broadcast `progress` (counts only) |

## Retention

`private.cleanup()` runs every hour at minute 17 (`quizrush-cleanup`, pg_cron schedule `17 * * * *`). It:

1. completes up to 500 overdue sessions with `end_reason = 'expired'`. Sessions expire 24 hours after creation;
   any state read also does this.
2. deletes sessions created more than **180 days** ago, along with all their game data.
3. deletes rate-limit counters older than **1 day**.

If pg_cron isn't available, the migration logs a notice instead of failing. In that case, run
`select private.cleanup();` from the SQL editor now and then.

## Settings (`sessions.settings`)

Defaults, then the mode's `default_settings`, then the host's choices are merged and clamped.
The values are listed in [GAME_RULES.md](GAME_RULES.md#settings).
