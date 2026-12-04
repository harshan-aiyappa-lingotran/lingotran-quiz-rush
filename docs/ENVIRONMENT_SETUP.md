# Environment setup

QuizRush runs locally with only Node.js and a hosted Supabase project.
**No Docker:** don't run `supabase start`, which needs Docker. Work against the hosted project instead.

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 22 or newer | Netlify builds with Node 22 (`netlify.toml`) |
| npm | Bundled with Node | |
| Supabase CLI | From `devDependencies` | Run it as `npx supabase …`. No global install needed. |
| Git | Any recent | Use the Lingotran work GitHub account |

Use the Lingotran work accounts for GitHub, Supabase and Netlify.

## 1. Install

```bash
git clone https://github.com/harshan-aiyappa-lingotran/lingotran-quiz-rush.git
cd lingotran-quiz-rush
npm install
```

## 2. Frontend environment (`.env.local`)

```bash
cp .env.example .env.local
```

| Variable | Required | Where to find it |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase Dashboard → Project Settings → API: the project URL (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase Dashboard → Project Settings → API Keys: the **publishable** key (`sb_publishable_…`) |
| `VITE_PUBLIC_SITE_URL` | No | The public site URL used in join links and QR codes. Defaults to the current origin. |

`VITE_*` values are compiled into the JavaScript bundle and are public by design. The publishable key is safe
there because RLS and the RPC checks protect the data.
**Never put a secret or service-role key in a `VITE_*` variable.**

Git ignores `.env` and `.env.*`, except `.env.example`.

## 3. Database

Apply the migrations to the hosted project:

```bash
npx supabase login                          # opens the browser; use the Lingotran account
npx supabase link --project-ref <ref>       # <ref> is the id in the project URL
npm run db:push                             # = npx supabase db push
```

This creates the tables, policies, functions, realtime triggers and cleanup job, and seeds the 6 modes and 12 packs.
The seed is safe to re-run.

In the Supabase Dashboard:

1. **Authentication → URL Configuration:** add `http://localhost:5390/**` to the Redirect URLs.
   Keep the production URL as the Site URL once it exists.
2. **Authentication → Sign In / Providers → Email:** either turn off **Confirm email**, so hosts can sign in
   straight after signing up, or keep it on and confirm through the email link. The built-in email sender has a
   low rate limit. A custom SMTP service would be a new service, so ask before adding one.
3. **Integrations → Cron** (or Database → Extensions → `pg_cron`): check that the job `quizrush-cleanup` exists:
   `select jobname, schedule from cron.job;`

## 4. Run

```bash
npm run dev        # http://localhost:5390 (fails rather than switching port if 5390 is busy)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on http://localhost:5391
```

To try the player side on a phone, both devices need to be on the same network. Run
`npm run dev -- --host` and open the "Network" URL on the phone. Then set `VITE_PUBLIC_SITE_URL` to that URL,
so the QR code points at it. Also add `http://<your-lan-ip>:5390/**` to the Supabase redirect URLs if you sign in there.

## 5. Tests

```bash
npm test                  # unit tests; integration tests are skipped unless configured
npm run typecheck
npm run lint
```

### Integration tests

`tests/integration/quizrush.integration.test.ts` plays real games against a Supabase project. Each test
player is its own client. It covers RLS, every mode's scoring, simultaneous answers, pause and resume,
reconnects, expiry, content validation, realtime broadcasts, polling and presence, and reads racing answers
at a round deadline.

The suite needs a test-only key that can create users and fast-forward round clocks. Put it in
**`.env.test.local`**, which is gitignored and never committed:

```bash
# .env.test.local
SUPABASE_SERVICE_ROLE_KEY=<secret key (sb_secret_…) or legacy service_role key>
# Optional: if they differ from .env.local
# SUPABASE_URL=https://<ref>.supabase.co
# SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

```bash
npm run test:integration
```

- **Use a test project, or run it outside live events.** It creates two throwaway host users
  (`quizrush-…@example.com`), eleven short games and two packs, then deletes the users.
  Deleting the users also deletes their games and packs.
- It sends about 30 join requests from your IP, well under the limit of 300 per minute.
- If it fails with "service role could not update rounds", the `service_role` role lacks table privileges in
  `public`. Supabase normally grants them; check **Project Settings → Data API**, or add a migration with
  `grant select, update on public.rounds, public.sessions to service_role;`.
- Never use this key in frontend code, in Netlify, or in CI logs.

### Browser tests (Playwright)

`tests/e2e/` drives the real app in Chromium: a desktop host and phone-sized players, against the Supabase
project in `.env.local`. They use the same `SUPABASE_SERVICE_ROLE_KEY` as the integration tests, to create
throwaway hosts and delete them afterwards.

| File | Covers |
|---|---|
| `quizrush.spec.ts`, `public.spec.ts` | Sign-up, a full game, landing, 404, theme, PIN validation |
| `auth.spec.ts` | Sign in and out, wrong password, password-reset form |
| `content.spec.ts` | Packs and questions, duplicating a pack, "Host with this pack", the phone menu |
| `modes.spec.ts` | Every game mode with 1 host and 2 players, including a discussion round |
| `settings.spec.ts` | Game setup options: teams (2, 3, 4), when scores show, speed bonus, shuffle, late joiners, live vote bars, get-ready countdown, a round ending on the clock, Two Truths with pack statements, and the writing time running out |
| `controls.spec.ts` | Lobby and host controls, cancelling, and that no button sits under the "Powered by Netlify" badge |

```bash
# test the production build…
VITE_PUBLIC_SITE_URL=https://lingotran-quiz-rush.netlify.app npm run build
npx vite preview --port 5391 --host 127.0.0.1
E2E_BASE_URL=http://127.0.0.1:5391 npm run test:e2e
E2E_BASE_URL=https://lingotran-quiz-rush.netlify.app npm run test:e2e   # …or the live site
```

Build with the live `VITE_PUBLIC_SITE_URL`, as above. The lobby then shows the same long join address as
production, and the phone-width checks catch an address that doesn't fit; a `127.0.0.1` address hides that.

With no `E2E_BASE_URL`, the tests start (or reuse) the dev server on port 5390. They run one game at a time
and take about 10 minutes. The same advice applies as for the integration tests: run them outside live events.
