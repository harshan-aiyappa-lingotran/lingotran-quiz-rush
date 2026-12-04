# Architecture

QuizRush is a single-page React app served as static files by Netlify. The app talks directly to
Supabase. The game rules live in Postgres functions, so there is no application server to run.

## Overview

```
  Host laptop / big screen                 Player phones (no account)
  ┌──────────────────────────┐             ┌──────────────────────────┐
  │ React SPA                │             │ React SPA                │
  │ dashboard, lobby,        │             │ join, play, results      │
  │ presenter, controls      │             │                          │
  └───┬──────────────▲───────┘             └───┬──────────────▲───────┘
      │ RPC (HTTPS)  │ broadcast hints         │ RPC (HTTPS)  │ broadcast hints
      ▼              │                         ▼              │
  ┌──────────────────┴─────────────────────────────────────────┴───────┐
  │ Supabase                                                           │
  │   Auth (hosts only)     PostgREST (RPC + table reads)   Realtime   │
  │                                   │                        ▲       │
  │                                   ▼                        │       │
  │   Postgres 17 ────────────────────────────── realtime.send()       │
  │     public schema   tables with row-level security, RPC functions  │
  │     private schema  game engine, scoring, rate limits (not exposed)│
  │     pg_cron         hourly cleanup                                 │
  └────────────────────────────────────────────────────────────────────┘

  Netlify CDN serves index.html and the JS/CSS bundles. It is not involved during a game.
```

## Principles

1. **The server decides.** Deadlines, correctness, points and phase changes happen in the database.
   The browser only displays state and sends intents ("I vote A").
2. **Each viewer gets their own view.** `get_player_state` and `get_host_state` build a JSON view of the game
   that contains only what that viewer may see. Answer keys never leave the database before the reveal.
3. **Realtime messages are hints, not data.** A broadcast says "something changed"; clients then refetch
   their view through an RPC. A lost message costs a few seconds, never correctness.
4. **Every action is safe to repeat.** Double clicks, retries, two host tabs and reconnects can't double-score
   or skip a round.
5. **Free tier only.** One Supabase Free project and one Netlify Free site. No extra services.

## Life of a round

1. The host presses **Start**. `start_session` copies the pack's questions into `rounds`. The public content
   and the private answer key are stored separately. Round 1 opens after a "get ready" period of at least 3 seconds.
2. The update to `sessions` and `rounds` fires a trigger that calls `realtime.send` with a `state` hint
   on the topic `quizrush:<session_id>`.
3. Every client refetches its own view.
4. A player answers with `submit_vote` or `submit_answer`. The function checks the player token, the session
   status, the round deadline and the answer format, then inserts one row. Unique keys allow one answer per
   player per round. A trigger broadcasts a `progress` hint containing counts only.
5. The round is **revealed** when the host presses Reveal, when the deadline passes, or (with auto-reveal on)
   when every player has answered. The reveal scores the round exactly once, stores `results` and broadcasts `state`.
6. The host presses **Next**. `next_round` is given the round id the host was looking at, so a double click
   returns `stale` instead of skipping a round.

### The lazy clock

No timer job runs per game. Each state read (`get_player_state`, `get_host_state`, `get_leaderboard`, and so on)
first calls `private.sync_session`, which applies every rule that is due, in one transaction:

- expire the session 24 hours after it was created
- close the Two Truths submission window at its deadline
- move a round from "get ready" (`active`) to answering (`voting`) when `opens_at` passes
- reveal the round at `ends_at`, or early once everyone has answered

Clients schedule a refetch for the exact moments in the round (`opens_at`, `ends_at`) and also poll every
15 seconds (every 3 seconds while the realtime connection is down). Someone always reads close to each
deadline, so the game moves on time.

## Identity and secrets

| Who | How they are identified | What they can reach |
|---|---|---|
| Anyone | Nothing | `game_modes` (read), `server_time`, `lookup_pin`, `join_session`, `get_leaderboard`, `get_session_results` |
| Player | Player id + 48-character random token, returned once by `join_session` | Player RPCs for their own session. Every call re-checks the token. |
| Host | Supabase Auth, email and password | Their own profile, packs, questions and sessions; host RPCs for sessions they own |

- **Player tokens.** The database stores only `sha256(token)` in `players.token_hash`. Hosts can't read
  that column. The browser keeps the id and token in `localStorage` (`quizrush:player:<sessionId>`), which is
  how reconnecting works. Players never become Supabase Auth users.
- **Hosts.** Every host RPC locks the session and checks `host_id = auth.uid()`. Anyone else gets `not_session_host`.
  Row-level security (RLS) shows a host only their own sessions and the rows inside them.
- **Answer keys.** These live in `questions.answer` (built-in and own packs, readable only by signed-in hosts)
  and `rounds.answer_key` / `rounds.explanation` (never selectable by clients). Player views get round
  content through `private.visible_content`. It hides Who Am I clues that the server clock hasn't unlocked
  yet, and hides the Two Truths author and lie until the reveal.
- **Keys in the frontend.** The frontend only ever holds the Supabase **publishable** key. A secret or
  service-role key is used only by the integration test runner on a developer machine. Never put it in
  `VITE_*` variables or Netlify.

### Database hardening

- RLS is on for every table. All table privileges are revoked from `anon` and `authenticated`, then granted
  back one by one: read on `game_modes`, the host's own profile, packs and questions, and read-only access
  to the host's own sessions. Writes to game tables happen only inside functions.
- Every function is `security definer` with `set search_path = ''` and fully qualified names.
  The `private` schema is not exposed by the API, and `execute` on it is revoked from client roles.
  Public RPCs are granted one by one to `anon` and/or `authenticated`.
- The database validates input: nicknames (length, characters, blocked words), avatars (allow-list),
  PIN format, answer sizes, Two Truths statements, and the content of every pack and question
  (`questions_validate` and `game_packs_validate` triggers).
- Rate limits are counted in `private.rate_limits`:

| Action | Limit |
|---|---|
| `lookup_pin` | 40 per minute per IP |
| `join_session` | 60 per minute per IP |
| `create_session` | 30 per hour per host |
| Open (not completed) sessions | 10 per host |
| Players per session | `max_players` setting: default 150, maximum 200 |

## Realtime

- **One public broadcast channel per game:** `quizrush:<session_id>`.
- **Database triggers send three events:**
  - `state`: the session or a round changed
  - `players`: someone joined, or was removed
  - `progress`: the answer count changed. For poll modes with live results on, it also carries the A/B split.
- **Payloads contain no answers, tokens or private data.** Anyone who knows the session id could subscribe,
  so the hints are designed to be public.
- **Presence** on the same channel shows who is online. The presence key is the player id, or `host`.
- **Read-only screens** (leaderboard and results) listen for `state` and refetch.

## Time

- The database clock is the only one that counts. Rounds store `opens_at` and `ends_at`.
  An answer before `opens_at` is rejected with `round_not_open`. An answer later than `ends_at` + 1 second
  of network grace is rejected with `time_up`.
- Clients estimate their offset from the database clock with `server_time()`. The estimate is NTP-style:
  it uses the midpoint of the request and prefers low-latency samples. Countdowns use this offset.
  A phone with a wrong clock shows a slightly wrong countdown but is scored correctly.
- Pausing freezes the game. On resume, the current round's deadlines move forward by the paused time.

## Concurrency and idempotency

- **Lock order** is always the session row (`FOR NO KEY UPDATE`), then the round row. Player submissions take
  `FOR SHARE` on the round, so a reveal waits for answers in flight, and no answer lands after the reveal.
- **Unique keys** allow one vote and one response per player per round, one Two Truths submission per player,
  and one nickname per session (case-insensitive).
- **Scoring** happens once per round. The reveal acts only on a round that is still open, and the `scores`
  ledger has a unique key per player, round and reason. A trigger keeps `players.score` in sync with the ledger.
- **Host commands** are safe to repeat. `next_round(p_expected_round_id)` returns `{ "stale": true }` when the
  round has already moved on. `award_bonus` allows one creativity bonus per player per round.

## Design decisions

| # | Decision | Why | Trade-off |
|---|---|---|---|
| 1 | Game logic in Postgres functions; no app server | One transactional place for the rules. Nothing extra to host or pay for. | SQL is harder to test. Covered by the integration suite. |
| 2 | Lazy clock (rules applied on read) instead of a timer per round | No background workers. Every reader sees a consistent state. | State changes only when someone reads, so clients schedule reads at deadlines and poll. |
| 3 | Broadcast hints from the database instead of Postgres Changes | Players have no Auth identity, so RLS-filtered change feeds can't authorize them. Hints carry no row data, so a public channel is safe. | One extra RPC per hint. |
| 4 | Player id + token instead of accounts or anonymous sign-in | No friction for players. Only hosts count toward the Auth monthly-active-user quota. | Clearing browser storage loses the seat. The player rejoins under a new nickname. |
| 5 | Static site on Netlify with no functions | Free plan credits go only to deploys, bandwidth and requests. | No server-side rendering (not needed). |

## Free-tier capacity

Limits were checked on 2026-12-04. The full table and sources are in [DEPLOYMENT.md](DEPLOYMENT.md#free-tier-limits).

- **Realtime connections (200 per project).** Each open tab is one connection: the host dashboard,
  the presenter screen, each player's phone and each leaderboard page. All games running at the same time
  share this limit.
- **Realtime messages (100 per second, presence 20 per second, 2 million per month).** Each vote or answer
  sends one `progress` hint to everyone in the room.
  - **Estimated, not measured:** Supabase's docs don't say outright whether a broadcast counts once per receiving client.
    If it does, a room of N players answering at once creates about N² deliveries. For 30 players, that is roughly
    900 messages within a few seconds, which is more than 100 per second.
  - Over the limit, Supabase disconnects clients and supabase-js reconnects. The game stays correct through
    3-second polling, but live updates lag.
  - Before a large event, run a rehearsal with the expected room size. If it disconnects, coalesce `progress`
    broadcasts (for example, at most one per round per second). That is a database-only change.
- **Database (500 MB) and egress (5 GB per month).** Game rows and RPC payloads are small JSON.
  Sessions are deleted 180 days after creation.
- **Auth (50,000 monthly active users).** Only hosts sign in.
- **Pausing.** Supabase pauses Free projects after about a week without activity. Resume the project
  from the dashboard before an event.
- **Netlify (300 credits per month).** Each production deploy costs 15 credits. A game costs Netlify only
  the first page load on each device; game traffic goes to Supabase.
