import { defineConfig, devices } from '@playwright/test'

// Browser end-to-end tests (tests/e2e). They drive the real app against the
// hosted Supabase project, so they create a real host account and delete it
// afterwards; see tests/e2e/quizrush.spec.ts for what they need.
//
//   npm run test:e2e                                   → local dev server (port 5390)
//   E2E_BASE_URL=https://lingotran-quiz-rush.netlify.app npm run test:e2e   → live site
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5390'
const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)/.test(baseURL)

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  // One game at a time: the tests share one hosted database.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The app honours prefers-reduced-motion (MotionConfig reducedMotion="user"),
    // which stops looping animations, e.g. the pulsing Start game button, that
    // would otherwise never be "stable" enough for Playwright to click.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: isLocal
    ? { command: 'npm run dev', url: baseURL, reuseExistingServer: true, timeout: 60_000 }
    : undefined,
})
