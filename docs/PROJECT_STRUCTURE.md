# Project structure

```
lingotran-quiz-rush/
├── index.html                  App shell (dark theme, Lingotran favicon)
├── netlify.toml                Netlify build, SPA redirect, security headers, asset caching
├── vite.config.ts              Dev server on 5390 (preview 5391), "@" → src alias, vendor chunks
├── vitest.config.ts            Test runner config (unit + integration)
├── components.json             shadcn/ui settings
├── .env.example                Frontend environment template (copy to .env.local)
├── public/brand/               Favicon
├── docs/                       This documentation
├── supabase/
│   ├── config.jsonc            Local auth settings (site URL and redirects on port 5390)
│   └── migrations/             Database schema, security, engine, realtime, retention, seed data
├── tests/
│   └── integration/            End-to-end database tests against a real Supabase project
└── src/
    ├── main.tsx                Entry: React Query, router, auth provider, toasts
    ├── App.tsx                 Route table
    ├── index.css               Tailwind v4 theme and Lingotran colours
    ├── assets/brand/           Lingotran wordmarks (white, purple) and icon
    ├── data/                   Everything that talks to Supabase
    ├── game/                   Game rules on the client: modes, avatars, validation, view helpers
    ├── hooks/                  React hooks for auth, clock, live game state, host commands
    ├── components/             Shared UI pieces (+ shadcn/ui primitives in ui/)
    ├── layouts/                Dashboard (signed-in) and public layouts
    ├── pages/                  One file per route
    └── lib/                    Class-name helper, reload after a deploy, new-version prompt
```

## `src/data/`: Supabase access

| File | Purpose |
|---|---|
| `supabase.ts` | The single Supabase client (publishable key only) and `isSupabaseConfigured` |
| `rpc.ts` | Typed RPC wrapper. Turns database errors into `QuizRushError`. |
| `errors.ts` | Error codes and player-friendly messages |
| `clock.ts` | Server clock offset (`server_time()` sampling) and `serverNow()` |
| `auth.ts` | Host sign-in, sign-up and password reset |
| `catalog.ts` | Game modes, packs and questions (host content) |
| `host.ts` | Host RPCs: create, start, reveal, next, pause, end, bonus, dashboard |
| `player.ts` | Player RPCs: lookup PIN, join, state, vote, answer, statements, leave |
| `playerStorage.ts` | Player id + token for reconnecting: per tab (`sessionStorage`) and per browser (`localStorage`) |
| `types.ts` | TypeScript types for every RPC payload |

## `src/game/`: game logic and views

| File | Purpose |
|---|---|
| `modes.ts` | Mode catalogue, visuals, engine labels, answer colours |
| `avatars.ts` | The 20 avatars and the 4 team names. Must match `private.valid_avatar()`. |
| `validation.ts` | PIN pattern, nickname and statement checks (mirrors the database) |
| `engine.ts` | Stage derivation, countdown maths, leaderboard visibility, formatting helpers |
| `content.ts` | Question editor model for each engine |
| `rounds/HostRound.tsx` | Presenter (big screen) view of a round, per engine. It never shows answers. |
| `rounds/PlayerRound.tsx` | Player's answering view, per engine |
| `rounds/SubmissionForm.tsx` | Two Truths statement form |

## `src/hooks/`

| File | Purpose |
|---|---|
| `useAuth.tsx` | Auth context and the current host |
| `useNow.ts` | Ticking server-synchronised "now" for countdowns |
| `useLiveGame.ts` | Live host or player state: a small version poll (players every 2 s, host every 1 s), a full refetch when the version changes, Realtime hints for the host, deadline timers |
| `useHostActions.ts` | Host commands as mutations. Every command refetches state. |
| `useSessionSignals.ts` | Lightweight realtime listener for leaderboard and results pages |

## `src/components/`

| Component | Purpose |
|---|---|
| `BrandLogo` | Lingotran wordmark and icon |
| `AppSidebar`, `DashboardHeader` | Dashboard navigation |
| `GameCard`, `GameModeSelector`, `GamePackCard` | Game catalogue and pack picker |
| `content/` (`PackDialog`, `PackDetail`, `QuestionEditor`, `FieldError`) | Host content editor |
| `RoomCodeDisplay`, `QRCodeDisplay`, `WaitingRoom`, `PlayerGrid`, `PlayerAvatar` | Lobby |
| `QuestionCard`, `AnswerOption`, `VotingPanel`, `CountdownTimer` | Round screens |
| `HostGameControls` | Start, pause, reveal, next, end |
| `ResultReveal`, `LiveLeaderboard`, `WinnerPodium`, `ConfettiCelebration` | Reveals and results |
| `SessionStatusBadge`, `Feedback` | Status pill; loading, empty and error states |
| `ui/` | shadcn/ui primitives (button, card, dialog, tabs and so on) |

## `src/pages/`: routes

| Route | Page | Access |
|---|---|---|
| `/` | `LandingPage` | Public |
| `/login` | `LoginPage` | Public |
| `/join` | `JoinPage` | Public (players) |
| `/lobby/:sessionId` | `LobbyPage` | Player waiting room |
| `/host/:sessionId` | `HostPage` | Host (session owner) |
| `/play/:sessionId` | `PlayPage` | Player |
| `/leaderboard/:sessionId` | `LeaderboardPage` | Public, read-only |
| `/results/:sessionId` | `ResultsPage` | Public, read-only |
| `/dashboard` | `DashboardPage` | Signed-in host |
| `/games`, `/games/:mode` | `GamesPage`, `GameModePage` | Signed-in host |
| `/content` | `ContentPage` | Signed-in host |
| `*` | `NotFoundPage` | Public |

## Tests

| Location | What it covers |
|---|---|
| `src/**/*.test.ts` | Unit tests: clock sync, errors, player storage, validation, engine helpers, and database ↔ frontend contracts (avatars, PIN alphabet, modes, error codes) |
| `tests/integration/` | Full games against a real Supabase project, one client per player. Skipped without credentials. |
