/**
 * QuizRush browser tests: a host and a player, each in their own browser
 * context, play a full game through the real UI against the hosted Supabase
 * project.
 *
 * The suite signs up a real host account, so it is SKIPPED unless it can clean
 * up afterwards. It needs (env, or the gitignored .env.local / .env.test.local):
 *
 *   VITE_SUPABASE_URL            the project the app under test talks to
 *   SUPABASE_SERVICE_ROLE_KEY    test-only: deletes the e2e host accounts
 *                                (their games and players are removed with them)
 *
 * Run: npm run test:e2e   (or E2E_BASE_URL=https://… npm run test:e2e)
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

function parseEnvFile(relative: string): Record<string, string> {
  const path = new URL(relative, import.meta.url)
  if (!existsSync(path)) return {}
  const out: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '')
  }
  return out
}
const fileEnv = { ...parseEnvFile('../../.env.local'), ...parseEnvFile('../../.env.test.local') }
const env = (k: string) => process.env[k] ?? fileEnv[k]
const SUPABASE_URL = env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL')
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY')

// Test hosts use this prefix so cleanup can find them (including leftovers
// from an interrupted run). The domain must accept mail for Supabase to allow
// sign-up; no email is sent while email confirmation is off.
const EMAIL_PREFIX = 'quizrush-e2e-'
const hostEmail = `${EMAIL_PREFIX}${Date.now()}@lingotran.com`
const hostPassword = `E2e-${Math.random().toString(36).slice(2, 10)}-pass`

async function deleteTestHosts() {
  const admin = createClient(SUPABASE_URL!, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (error) throw error
  // This run's host, plus leftovers older than 2 hours — never another run still in progress.
  const cutoff = Date.now() - 2 * 3600_000
  for (const u of data.users) {
    const stale = u.email?.startsWith(EMAIL_PREFIX) && Date.parse(u.created_at) < cutoff
    if (u.email === hostEmail || stale) await admin.auth.admin.deleteUser(u.id)
  }
}

async function readPin(page: Page): Promise<string> {
  const label = await page.getByRole('button', { name: /^Game PIN/ }).getAttribute('aria-label')
  const pin = label?.match(/^Game PIN ([A-Z0-9 ]+)\./)?.[1]?.replace(/\s/g, '')
  expect(pin, 'game PIN shown in the lobby').toMatch(/^[A-Z0-9]{6}$/)
  return pin!
}

test.describe('public pages', () => {
  test('landing page loads', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/QuizRush/)
  })

  test('joining with an unknown PIN shows a clear error', async ({ page }) => {
    await page.goto('/join')
    await page.getByLabel('Game PIN').fill('ZZZZ99')
    await page.getByRole('button', { name: 'Enter' }).click()
    await expect(page.getByText(/couldn't find a game with that PIN/i)).toBeVisible()
  })
})

test.describe('full game in the browser', () => {
  test.skip(!SUPABASE_URL || !SERVICE_KEY, 'needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to clean up the test host')
  test.afterAll(async () => {
    if (SUPABASE_URL && SERVICE_KEY) await deleteTestHosts()
  })

  test('host signs up, runs This or That, a player joins, votes and sees results', async ({ page: host, browser }) => {
    // --- host: create an account (email confirmation is off, so this signs in) ---
    await host.goto('/login')
    await host.getByRole('tab', { name: 'Create account' }).click()
    await host.locator('#name').fill('E2E Host')
    await host.locator('#email').fill(hostEmail)
    await host.locator('#password').fill(hostPassword)
    await host.getByRole('button', { name: 'Create host account' }).click()
    await expect(host).toHaveURL(/\/dashboard/)

    // --- host: set up a one-round game and open the lobby ---
    await host.goto('/games/this-or-that')
    const create = host.getByRole('button', { name: 'Create game & open lobby' })
    await expect(create).toBeEnabled() // a pack is selected once packs load
    const rounds = host.getByRole('slider', { name: 'Number of questions', exact: true })
    await rounds.focus()
    await rounds.press('Home')
    await expect(rounds).toHaveAttribute('aria-valuenow', '1')
    await create.click()
    await expect(host).toHaveURL(/\/lobby\//)
    const pin = await readPin(host)

    // --- player: join from a phone-sized browser with its own identity ---
    const playerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    const player = await playerContext.newPage()
    await player.goto('/join')
    await player.getByLabel('Game PIN').fill(pin)
    await player.getByRole('button', { name: 'Enter' }).click()
    await player.getByLabel('Nickname', { exact: true }).fill('E2E Player')
    await player.getByRole('button', { name: "Let's play!" }).click()
    await expect(player).toHaveURL(/\/lobby\//)
    await expect(player.getByText(/Waiting for the host/)).toBeVisible()

    // --- host: sees the player, starts the game ---
    await expect(host.getByText(/1 ready to play/)).toBeVisible()
    await host.getByRole('button', { name: 'Start game' }).click()
    await expect(host).toHaveURL(/\/host\//)

    // --- player: votes once the round opens ---
    await expect(player).toHaveURL(/\/play\//)
    const choice = player.locator('button[aria-pressed]').first()
    await expect(choice).toBeEnabled({ timeout: 30_000 })
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')

    // --- host: the only player has answered, so the round reveals itself early ---
    await expect(host.getByText(/Question 1 results/)).toBeVisible()
    await host.getByRole('button', { name: 'Final results' }).click()
    await expect(host).toHaveURL(/\/results\//)
    await expect(host.getByText('Final results').first()).toBeVisible()

    // --- player: lands on the same results ---
    await expect(player).toHaveURL(/\/results\//, { timeout: 30_000 })
    await expect(player.getByText('Final results').first()).toBeVisible()
    await expect(player.getByText('E2E Player').first()).toBeVisible()

    await playerContext.close()
  })
})
