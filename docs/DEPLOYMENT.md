# Deployment

QuizRush runs on **Supabase Free** (database, auth and realtime) and **Netlify Free** (static site).
The target cost is ₹0 per month.

- **Never enable a paid upgrade, add-on, auto-recharge or spend cap change.** If a limit is reached, stop
  and decide with the project owner.
- Use the Lingotran work accounts for GitHub, Supabase and Netlify.
- Don't add other hosting (no Vercel, no Docker) or a second deployment config.

## 1. Supabase

1. **Create or choose the project** in the Lingotran organisation, on the Free plan.
2. **Apply the database:**
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npm run db:push
   ```
3. **Auth URLs** (Authentication → URL Configuration):
   - Site URL: `https://<site-name>.netlify.app`
   - Redirect URLs: `https://<site-name>.netlify.app/**` and `http://localhost:5390/**`
4. **Email confirmation** (Authentication → Sign In / Providers → Email): either turn off **Confirm email**,
   or keep it on and accept the built-in sender's low rate limit. A custom SMTP provider is a new service,
   so get approval first.
5. **Cleanup job:** check that pg_cron is enabled and the job exists:
   ```sql
   select jobname, schedule, active from cron.job where jobname = 'quizrush-cleanup';
   ```
   If the row is missing, enable `pg_cron` (Integrations → Cron), then run:
   ```sql
   select cron.schedule('quizrush-cleanup', '17 * * * *', 'select private.cleanup()');
   ```
6. **Keys:** the frontend needs only the project URL and the **publishable** key. Don't create extra secret
   keys for the site.
7. **Leave these off:**
   - Branching
   - The Supabase GitHub integration. Migrations are applied with the CLI, as in step 2.
   - Any add-on

## 2. Netlify

The repository must contain the code before Netlify can import it.

1. Netlify → **Add new project → Import an existing project → GitHub**. Authorise with the Lingotran account
   and pick `harshan-aiyappa-lingotran/lingotran-quiz-rush`.
2. **Build settings** come from `netlify.toml`. Leave the UI fields empty or matching:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Node version: 22
3. **Environment variables** (Project configuration → Environment variables). They are build-time values:

   | Key | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |
   | `VITE_PUBLIC_SITE_URL` | `https://<site-name>.netlify.app` |

   **Never add a secret or service-role key to Netlify.**
4. **Pick the site name before the first deploy** (Project configuration → Change project name) so the
   free subdomain `https://<site-name>.netlify.app` is final. Every production deploy costs credits, so this
   avoids a redeploy just to fix URLs.
5. **Deploy.** Netlify auto-deploys every push to `main`.
   - Each production deploy costs 15 credits.
   - Batch your changes and push to `main` when a release is ready.
   - Deploy previews and branch deploys are free.
   - Don't buy a custom domain.

`netlify.toml` already provides:

- the SPA fallback (`/* → /index.html 200`), so deep links like `/join` and `/results/<id>` work on refresh
- security headers
- long-term caching for the hashed files in `/assets/*`

## 3. Post-deploy checklist

Deployment counts as done only when every item below passes on the live URL.

- [ ] `https://<site-name>.netlify.app` loads, with the Lingotran logo and favicon.
- [ ] Refreshing on `/join` and on `/login` loads the page, not a 404.
- [ ] A host can sign up or sign in, and lands on `/dashboard`.
- [ ] The host creates a Rapid Fire game. The lobby shows the room code and a QR code pointing at the live URL.
- [ ] A phone on mobile data joins with the QR code. The player appears in the lobby without a refresh, which proves realtime works.
- [ ] The host starts the game. Both screens count down together. An answer is accepted, the reveal shows points, and Next works.
- [ ] Pause and resume work. After the game ends, `/results/<id>` shows the podium and awards.
- [ ] Refreshing the phone mid-game resumes as the same player.
- [ ] The browser console shows no errors and no blocked requests.
- [ ] In DevTools → Sources, search the JS bundle for `sb_secret` and `service_role`. Neither should appear.
- [ ] Netlify → Usage and Supabase → Usage both look normal.

Then record the live URL in `README.md`.

## 4. Rollback

- **Frontend:** Netlify → Deploys → choose the last good production deploy → **Publish deploy**.
  Rolling back costs no credits.
- **Database:** migrations only move forward. Write a new migration that reverses the change, run the
  integration tests against it, then `npm run db:push`. Avoid editing a migration that has already been applied.
- **Bad content:** hosts can fix or delete their own packs in `/content`. The built-in packs are restored by
  re-applying `20261204000600_seed_content.sql`.

## 5. Monitoring

- **Netlify:** Team → Usage & billing → credits used this month.
- **Supabase:** Organization → Usage: database size, egress, auth MAU, realtime connections and messages.
- **Before an event:** open the Supabase project to make sure it isn't paused. Free projects pause after
  about a week of inactivity. Paused projects resume from the dashboard.

## Free-tier limits

Checked 2026-12-04. Plans change, so re-check the sources before relying on a number.

### Supabase Free

| Resource | Free plan | What it means for QuizRush |
|---|---|---|
| Database size | 500 MB per project | Game data is deleted after 180 days |
| Egress | 5 GB per month | RPC responses are small JSON |
| Monthly active users (Auth) | 50,000 | Only hosts sign in |
| Active free projects | 2 | QuizRush needs one |
| Inactivity | Paused after about 1 week | Resume from the dashboard before events |
| Realtime concurrent connections | 200 | Every open tab across all live games counts |
| Realtime messages | 100 per second; 2 million per month | One `progress` hint per answer, sent to the whole room ([capacity notes](ARCHITECTURE.md#free-tier-capacity)) |
| Realtime presence messages | 20 per second | Bursts of joins in a big room can hit this |
| Broadcast payload | 256 KB | Hints are under 1 KB |
| Overage | None on Free | Usage is restricted instead of billed |

Sources:

- [Supabase pricing](https://supabase.com/pricing)
- [Realtime limits](https://supabase.com/docs/guides/realtime/limits)
- [Realtime pricing](https://supabase.com/docs/guides/realtime/pricing)
- [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)

### Netlify Free

| Resource | Free plan |
|---|---|
| Credits | 300 per month, hard limit. When they run out, projects pause until the next cycle. Unused credits don't roll over. |
| Production deploy | 15 credits each. Failed deploys, rollbacks, deploy previews and branch deploys are free. |
| Bandwidth | 20 credits per GB |
| Web requests | 2 credits per 10,000 |
| Functions compute | 5 credits per GB-hour (QuizRush uses none) |
| Concurrent builds | 1 |

Example month within 300 credits: 10 production deploys (150) + 5 GB bandwidth (100) + 250,000 requests (50).

Sources:

- [Netlify pricing](https://www.netlify.com/pricing/)
- [How credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)
- [Credit-based pricing plans](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)
