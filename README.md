<p align="center">
  <img src="src/assets/brand/lingotran-wordmark-purple.png" alt="Lingotran" height="56">
</p>

# Lingotran QuizRush

**Break the Ice. Spark Connections. Have Fun.** Powered by Lingotran.

QuizRush is a real-time multiplayer icebreaker game for classrooms, staff rooms and team meetings.
A host signs in, picks a game and puts a 6-character room code and QR code on the big screen.
Players join from their phones with a nickname and an avatar. Players don't need an account.
The database decides every answer, deadline and point, so nobody can change a score from the browser.

## Game modes

| Mode | Priority | How it plays | How you score |
|---|---|---|---|
| Would You Rather | 1 | Pick one of two options and see how the room split. | Taking part |
| This or That | 1 | Quick-fire two-option picks. | Taking part |
| Two Truths and a Lie | 1 | Everyone writes three statements, then the room hunts for each lie. | Spotting lies, fooling the room |
| Rapid Fire | 1 | Timed multiple-choice questions, with optional discussion breaks. | Correct answer plus a speed bonus |
| Who Am I? | 2 | Clues unlock one at a time. Guess early for more points. | Correct answer plus a bonus per unseen clue |
| Guess the Emoji | 2 | Decode an emoji phrase. Small typos are forgiven. | Correct answer plus a speed bonus |

There are no negative points in any mode. The full rules are in [docs/GAME_RULES.md](docs/GAME_RULES.md).

## Features

- **Host dashboard:** the game catalogue, 12 built-in question packs, your own packs and questions, recent games and stats.
- **Lobby:** room code, QR code and a live player list. Late join, teams (2–4) and a player cap are optional.
- **Host controls:** start, pause and resume, reveal, next round, end the game, remove a player, award bonus points.
- **Player screen:** answers are checked on the server, the countdown follows the server clock, and live results show for polls.
- **Results:** a live leaderboard, a podium, awards and a shareable results page.
- **Reconnect:** a player who refreshes or loses signal rejoins as the same player with the same score.
- **Look and feel:** a dark, motion-rich interface (Framer Motion) with Lingotran branding.

## Tech stack

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4, shadcn/ui, Lucide icons |
| Motion | Framer Motion |
| Routing and data | React Router, TanStack Query |
| Backend | Supabase: Postgres (row-level security and RPC functions), Auth, Realtime |
| Hosting | Netlify Free (static site) |
| Tests | Vitest |

There is no separate backend server, no Docker and no paid service.

## Quick start

You need Node.js 22 or newer and npm.

```bash
npm install
cp .env.example .env.local   # add your Supabase URL and publishable key
npm run dev                  # http://localhost:5390
```

The database schema is in [`supabase/migrations/`](supabase/migrations/). Apply it with `npm run db:push`.
Full setup steps are in [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server on port 5390 |
| `npm run build` | Type-checks, then builds to `dist/` |
| `npm run preview` | Serves the build on port 5391 |
| `npm run lint` | Runs oxlint |
| `npm run typecheck` | Type-checks the app without building |
| `npm test` | Runs all tests. Integration tests are skipped when no test credentials are set. |
| `npm run test:watch` | Runs the tests in watch mode |
| `npm run test:integration` | Runs only the end-to-end database tests against a real Supabase project |
| `npm run test:e2e` | Runs the Playwright browser tests (local dev server, or the live site with `E2E_BASE_URL`) |
| `npm run db:push` | Applies the migrations to the linked Supabase project |

## Documentation

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the system fits together: security, realtime, timing, design decisions, free-tier capacity |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Tables, enums, RPC functions, triggers, retention, migrations |
| [GAME_RULES.md](docs/GAME_RULES.md) | Every mode's flow and scoring, settings, awards, answer matching |
| [PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) | What each folder and file is for |
| [ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) | Local setup, environment files, database, tests |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Supabase and Netlify setup, release checklist, rollback, free-tier limits |

## Status

- **Live:** https://lingotran-quiz-rush.netlify.app (Netlify Free, deployed from `main`), on a Supabase Free project.
- The unit tests pass, and the integration suite passes against the live Supabase project. It needs a test-only
  secret key; see [ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md#integration-tests).
- **Capacity:** up to 200 players per game. Load-tested on the live project with 200 players in one game and
  400 across two games at once, with no errors. The numbers, and the monthly egress limit that matters most on
  the Free plan, are in [ARCHITECTURE.md](docs/ARCHITECTURE.md#free-tier-capacity).
