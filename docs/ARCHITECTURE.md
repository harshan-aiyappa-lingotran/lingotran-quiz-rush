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
  └───┬──────────────▲───────┘             └───┬──────────────────────┘
      │ RPC (HTTPS)  │ broadcast hints         │ RPC (HTTPS): poll every 2 s,
      │ poll every 1 s                         │ full state when the version changes
      ▼              │                         ▼
  ┌──────────────────┴─────────────────────────────────────────────────┐
  │ Supabase                                                           │
  │   Auth (hosts only)     PostgREST (RPC + table reads)   Realtime   │
  │                                   │                        ▲       │
  │                                   ▼                        │       │
  │   Postgres 17 ────────────────────────────── realtime.send()       │
  │     public schema   tables with row-level security, RPC functions  │
  │     private schema  game engine, scoring, presence, rate limits    │
  │                     (not exposed)                                  │
  │     pg_cron         hourly cleanup                                 │
  └────────────────────────────────────────────────────────────────────┘

  Netlify CDN serves index.html and the JS/CSS bundles. It is not involved during a game.
```

## Principles

1. **The server decides.** Deadlines, correctness, points and phase changes happen in the database.
   The browser only displays state and sends intents ("I vote A").
2. **Each viewer gets their own view.** `get_player_state` and `get_host_state` build a JSON view of the game
   that contains only what that viewer may see. Answer keys never leave the database before the reveal.
3. **Poll a version, fetch the view when it changes.** Each client asks a small RPC for a version string
   and refetches its full view only when the version changes. Realtime broadcasts are hints that only make the
   host's screen faster; they carry no data, and a lost one costs a second, never correctness.
4. **Every action is safe to repeat.** Double clicks, retries, two host tabs and reconnects can't double-score
   or skip a round.
5. **Free tier only.** One Supabase Free project and one Netlify Free site. No extra services.

## Life of a round

1. The host presses **Start**. `start_session` copies the pack's questions into `rounds`. The public content
   and the private answer key are stored separately. Round 1 opens after a "get ready" period of at least 3 seconds.
2. The update to `sessions` and `rounds` fires a trigger that calls `realtime.send` with a `state` hint
   on the topic `quizrush:<session_id>`. The host's screen refetches at once.
3. Phones see the new version on their next poll (within about 2 seconds) and refetch their own view.
4. A player answers with `submit_vote` or `submit_answer`. The function checks the player token, the session
   status, the round deadline and the answer format, then inserts one row. Unique keys allow one answer per
   player per round. Answer counts and live poll results reach screens through the polls; no broadcast is sent.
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

The polls call `sync_session` too. Clients also set a timer for each deadline (`ends_at`, the next Who Am I
clue, the Two Truths submission deadline) and, once a deadline has passed, poll every 0.7 seconds until they see
the change. Someone always reads close to each deadline, so the game moves on time.

Each transition in `sync_session` takes the session row with `FOR NO KEY UPDATE SKIP LOCKED`. When another
request is already applying a change, the reader skips it and returns the current state instead of
queueing behind it, and the next poll picks up the result.

## Polling and versions

| | Host screen | Player phone |
|---|---|---|
| Small poll | `poll_host_state` every 1 s (5 s in a background tab) | `poll_player_state` every 2 s, paused while the tab is hidden |
| Full view | `get_host_state` on a new version, a `state` broadcast, or a join (`players` broadcast, at most once a second) | `get_player_state` on a new version; every 15 s in the lobby to refresh the "who's here" list |
| Realtime | One connection, listening for `state` and `players` | None |

- **The poll** (about 270 bytes) returns `server_now`, the `version`, the session status, the player count,
  the current round's answer count and eligible count, live poll results when the viewer may see them, the
  Two Truths submission count, and, for a player, whether the host screen is open (`host_online`) or, for the
  host, how many players are online (`online_count`). Clients merge these counters into the view they already have.
- **The version** is an md5 of everything else a viewer sees change: session status, phase, pause, current
  round and its status and times, and the number of visible Who Am I clues. A player's version also covers the
  room's total score and their own score and team. The host's version covers the roster (count, total score,
  latest join), the Two Truths submission count and the set of online players. A round moving from "get ready"
  to answering doesn't change the version, because phones already count down to `opens_at`.
- **Roster sizes.** The host view lists every player (at most 200) with an online flag. A player's view lists
  only the 48 most recent arrivals, without scores; the leaderboard has the scores.
- **Presence.** Each authenticated call (`private.auth_player`, `private.auth_host`) records "seen now" in
  `private.player_presence` or `private.host_presence`, at most once every 15 seconds. "Online" means seen in
  the last 45 seconds. The host's poll keeps running in a background tab, so a minimised presenter window still
  counts as online.

## Identity and secrets

| Who | How they are identified | What they can reach |
|---|---|---|
| Anyone | Nothing | `game_modes` (read), `server_time`, `lookup_pin`, `join_session`, `get_leaderboard`, `get_session_results` |
| Player | Player id + 48-character random token, returned once by `join_session` | Player RPCs for their own session. Every call re-checks the token. |
| Host | Supabase Auth, email and password | Their own profile, packs, questions and sessions; host RPCs for sessions they own |

- **Player tokens.** The database stores only `sha256(token)` in `players.token_hash`. Hosts can't read
  that column. The browser keeps the id and token under `quizrush:player:<sessionId>`, which is how
  reconnecting works: in `sessionStorage` for the tab and in `localStorage` for the browser. A tab reads its
  own seat first, so two players in two tabs of one browser keep their own seats. Players never become
  Supabase Auth users.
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
- Rate limits are counted in `private.rate_limits`. A whole room often shares one public IP (office Wi-Fi,
  school network), so the per-IP limits are set for 200 players joining at once and guessing is limited
  separately:

| Action | Limit |
|---|---|
| Wrong or badly formatted PINs | 30 per minute per IP. After that, `lookup_pin` and `join_session` from that IP return `rate_limited` until the minute is over. |
| `lookup_pin` | 600 per minute per IP |
| `join_session` | 300 per minute per IP |
| `create_session` | 30 per hour per host |
| Open (not completed) sessions | 10 per host |
| Players per session | `max_players` setting: default 150, maximum 200 |

## Realtime

- **One public broadcast channel per game:** `quizrush:<session_id>`.
- **Database triggers send two events:**
  - `state`: the session or a round changed (a handful per round)
  - `players`: someone joined, or was removed
- **Who connects:** the host's lobby and presenter screen, and the read-only leaderboard and results pages
  while their game is still running. Player phones don't open a Realtime connection.
- **No per-answer events.** Votes, answers and Two Truths submissions are not broadcast. In a room of N players,
  one event per answer would mean N × N deliveries per round, far over the Free plan's 100 messages a second.
- **Payloads contain no answers, tokens or private data.** Anyone who knows the session id could subscribe,
  so the hints are designed to be public.

## Time

- The database clock is the only one that counts. Rounds store `opens_at` and `ends_at`.
  An answer before `opens_at` is rejected with `round_not_open`. An answer later than `ends_at` + 1 second
  of network grace is rejected with `time_up`.
- Clients estimate their offset from the database clock with `server_time()`. The estimate is NTP-style:
  it uses the midpoint of the request and prefers low-latency samples. Countdowns use this offset.
  A phone with a wrong clock shows a slightly wrong countdown but is scored correctly.
- Pausing freezes the game. On resume, the current round's deadlines move forward by the paused time.

## Concurrency and idempotency

- **Lock order** is always the session row (`FOR NO KEY UPDATE`), then the round row, then player rows. Player
  submissions take `FOR SHARE` on the round, so a reveal waits for answers in flight, and no answer lands after
  the reveal. Reads never update player rows (presence lives in its own tables), so hundreds of polls can't
  deadlock with a reveal that is scoring those players.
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
| 6 | Phones poll a version instead of using Realtime | The Free plan allows 200 Realtime connections and 100 messages a second per project, and each broadcast counts once per receiver. A 200-player room would pass both limits in its first round. Polling has no connection limit and fits 200 players per game. | Phones see a change about 1 to 2 seconds after it happens (the big screen sees it at once), and more requests mean more egress. |

## Free-tier capacity

Limits were checked on 2026-12-04. The full table and sources are in [DEPLOYMENT.md](DEPLOYMENT.md#free-tier-limits).

### Load test on the live project (2026-12-04)

A script played the game against the live Supabase Free project the way the app does: real joins, the same
polling intervals, players answering 0.5 to 10 seconds into each round, a few players idle in round 2.
All requests came from one IP, like a room on one Wi-Fi network. Test data was deleted afterwards.

| | One game, 200 players | Two games at once, 400 players |
|---|---|---|
| Joined | 200 of 200 in 45 s | 400 of 400 in 90 s |
| Join time (p50 / p95) | 117 ms / 176 ms | 131 ms / 2.1 s |
| Poll time (p50 / p95) | 57 ms / 72 ms | 59 ms / 93 ms |
| Answer time (p50 / p95) | 56 ms / 69 ms | 59 ms / 74 ms |
| Phone sees a new round or reveal (p50 / p95) | 1.2 s / 2.1 s | 1.3 s / 2.2 s |
| Busiest 10 seconds | 164 requests/s | 321 requests/s |
| Errors | 0 | 0 |

Rounds ended early when everyone had answered and at the deadline when some players were idle. The host screen
saw every player arrive and showed all of them online.

### What limits a game

- **Players per game: 200** (the `max_players` cap). Tested at 200.
- **Players at once: tested at 400** across two games. Response times were still under 100 ms at p95; joins
  slowed to about 2 seconds at p95. Above 400 is untested.
- **Realtime connections (200 per project).** Only host screens and open leaderboard or results pages connect,
  so this no longer limits players.
- **Realtime messages (100 per second, 2 million per month).** A few `state` events per round, plus one
  `players` event per join, each delivered to the host screen.
- **Egress (5 GB per month)** is the limit a busy month reaches first. Measured response sizes: a poll is about
  0.3 KB of JSON plus about 1 KB of headers, a player's full view about 7 KB, and the host's full view about 70 KB
  with 200 players. A 200-player game uses up to about 15 MB a minute, or up to about 300 MB for a 20-minute game.
  That is an upper bound: it counts uncompressed bodies, and responses are gzip-compressed on the wire. Egress
  grows with the number of players, so smaller games use proportionally less. Check usage in the Supabase
  dashboard before a large event.
- **Database (500 MB).** Game rows are small JSON. Sessions are deleted 180 days after creation.
- **Auth (50,000 monthly active users).** Only hosts sign in.
- **Pausing.** Supabase pauses Free projects after about a week without activity. Resume the project
  from the dashboard before an event.
- **Netlify (300 credits per month).** Each production deploy costs 15 credits. A game costs Netlify only
  the first page load on each device; game traffic goes to Supabase.
