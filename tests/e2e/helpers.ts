/**
 * Shared helpers for the QuizRush browser tests (tests/e2e/*.spec.ts).
 *
 * Every suite that needs a host creates its OWN test account with the
 * service-role key (no sign-up email, no sign-up rate limit), signs in once
 * through the real login form and reuses that browser session. Accounts are
 * deleted afterwards (their packs, games and players cascade with them).
 *
 * Needs (env, or the gitignored .env.local / .env.test.local):
 *   VITE_SUPABASE_URL            the project the app under test talks to
 *   SUPABASE_SERVICE_ROLE_KEY    test-only: creates and deletes the test hosts
 *
 * Selectors use roles, labels and visible text only — never CSS classes — so a
 * restyle does not break the suite.
 */
import { existsSync, readFileSync } from 'node:fs'
import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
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

export const CAN_RUN = Boolean(SUPABASE_URL && SERVICE_KEY)
export const SKIP_REASON = 'needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (test hosts are created and deleted with the service key)'

/** Same prefix as quizrush.spec.ts so either suite sweeps the other's leftovers. */
const EMAIL_PREFIX = 'quizrush-e2e-'

/** Players join from phone-sized browsers. */
export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce' as const,
}

/**
 * Netlify's Free plan injects a public "Powered by Netlify" badge
 * (/.netlify/scripts/hud) into every production page: a 202 × 64 px card fixed
 * to the bottom-right corner, above everything. Suites block the real one and
 * exercise the app itself; controls.spec.ts checks the corner with a stand-in.
 */
export async function blockNetlifyBadge(context: BrowserContext) {
  await context.route('**/.netlify/scripts/hud**', (route) => route.abort())
}

export const NETLIFY_BADGE = { width: 202, height: 64 }

/** Adds a stand-in with the badge's size and place, so the corner is checked on local builds too. */
export async function simulateNetlifyBadge(context: BrowserContext) {
  await blockNetlifyBadge(context)
  await context.addInitScript(({ width, height }) => {
    const add = () => {
      if (document.getElementById('e2e-netlify-badge')) return
      const el = document.createElement('div')
      el.id = 'e2e-netlify-badge'
      el.setAttribute('aria-hidden', 'true')
      Object.assign(el.style, {
        position: 'fixed', right: '0', bottom: '0', width: `${width}px`, height: `${height}px`,
        zIndex: '2147483645', background: 'rgba(255, 0, 0, 0.3)',
      })
      document.body.appendChild(el)
    }
    if (document.body) add()
    else document.addEventListener('DOMContentLoaded', add)
  }, NETLIFY_BADGE)
}

/**
 * The page fits the screen's width (a wider page makes a phone zoom out), and,
 * scrolled to the very bottom where a tap on a bottom control happens, the
 * control is fully on screen and out of the badge's corner.
 */
export async function expectClearOfBadge(page: Page, control: Locator) {
  await expect(control).toBeVisible()
  const name = (await control.textContent())?.trim() || (await control.getAttribute('aria-label'))
  const screen = page.viewportSize()!
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(pageWidth, `the page around "${name}" is no wider than the ${screen.width}px screen`).toBeLessThanOrEqual(screen.width)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(150)
  const box = (await control.boundingBox())!
  const { width, height } = screen
  expect(box.y + box.height, `"${name}" fits on screen at the bottom of the page`).toBeLessThanOrEqual(height + 0.5)
  const underBadge = box.x + box.width > width - NETLIFY_BADGE.width && box.y + box.height > height - NETLIFY_BADGE.height
  expect(underBadge, `"${name}" (${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}×${Math.round(box.height)}) is under the badge corner of a ${width}×${height} screen`).toBe(false)
}

/** A fresh phone-sized browser for one player. */
export async function newPhone(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext(PHONE)
  await blockNetlifyBadge(context)
  return context
}

/**
 * A signed-out big-screen browser, like a second screen showing /leaderboard to
 * the room. The leaderboard setting decides what this screen and the phones
 * show; the host's own screens always show the scores (docs/GAME_RULES.md).
 */
export async function newBigScreen(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })
  await blockNetlifyBadge(context)
  return context
}

function admin() {
  return createClient(SUPABASE_URL!, SERVICE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface TestHost {
  id: string
  email: string
  password: string
  name: string
  storageState?: Awaited<ReturnType<BrowserContext['storageState']>>
}

export async function createHost(label: string): Promise<TestHost> {
  const email = `${EMAIL_PREFIX}uc-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@lingotran.com`
  const password = `E2e-${Math.random().toString(36).slice(2, 12)}-pass`
  const name = `E2E ${label}`
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  })
  if (error || !data.user) throw error ?? new Error('createUser returned no user')
  return { id: data.user.id, email, password, name }
}

/** Deletes these hosts, plus e2e leftovers older than 2 hours (never a run in progress). */
export async function deleteHosts(hosts: (TestHost | undefined)[]) {
  const a = admin()
  for (const h of hosts) if (h) await a.auth.admin.deleteUser(h.id)
  const { data } = await a.auth.admin.listUsers({ perPage: 1000 })
  const cutoff = Date.now() - 2 * 3600_000
  for (const u of data?.users ?? []) {
    if (u.email?.startsWith(EMAIL_PREFIX) && Date.parse(u.created_at) < cutoff) await a.auth.admin.deleteUser(u.id)
  }
}

/** Counts rows the service role can still see for these hosts (cleanup check). */
export async function leftoverRows(hostIds: string[]): Promise<{ sessions: number; packs: number }> {
  const a = admin()
  const sessions = await a.from('sessions').select('id', { count: 'exact', head: true }).in('host_id', hostIds)
  const packs = await a.from('game_packs').select('id', { count: 'exact', head: true }).in('owner_id', hostIds)
  return { sessions: sessions.count ?? -1, packs: packs.count ?? -1 }
}

export async function fillSignIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

/** Signs in through the real login form once and keeps the browser session for later contexts. */
export async function signInOnce(browser: Browser, host: TestHost) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/login')
  await fillSignIn(page, host.email, host.password)
  await expect(page).toHaveURL(/\/dashboard/)
  host.storageState = await context.storageState()
  await context.close()
}

export async function openAsHost(browser: Browser, host: TestHost): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: host.storageState, reducedMotion: 'reduce' })
  await blockNetlifyBadge(context)
  const page = await context.newPage()
  return { context, page }
}

/** Radix sliders: Home = minimum, End = maximum; ArrowRight steps up. */
export async function setSlider(page: Page, label: string, key: 'Home' | 'End', stepsUp = 0) {
  const thumb = page.getByRole('slider', { name: label, exact: true })
  await thumb.focus()
  await thumb.press(key)
  for (let i = 0; i < stepsUp; i++) await thumb.press('ArrowRight')
}

export async function readPin(page: Page): Promise<string> {
  const label = await page.getByRole('button', { name: /^Game PIN/ }).getAttribute('aria-label')
  const pin = label?.match(/^Game PIN ([A-Z0-9 ]+)\./)?.[1]?.replace(/\s/g, '')
  expect(pin, 'game PIN shown in the lobby').toMatch(/^[A-Z0-9]{6}$/)
  return pin!
}

export interface GameOptions {
  title?: string
  /** Pack card to select (accessible name match); default = the first pack. */
  pack?: RegExp
  /** Rounds: 'min' = 1, 'max' = all questions, or an exact count (from 1). */
  rounds?: 'min' | 'max' | number
  /** Get-ready countdown before answers open; default turns it off to keep tests fast. */
  keepGetReady?: boolean
  /** Two Truths and a Lie: shortest writing time (1 minute). */
  shortWriting?: boolean
  /** Get-ready countdown in seconds (overrides keepGetReady). */
  readSeconds?: number
  /** Time per question in seconds: 5, 10, … 120. */
  durationSeconds?: number
  leaderboard?: 'Always visible' | 'After each reveal' | 'Only at the end'
  teams?: 'Individual play' | '2 teams' | '3 teams' | '4 teams'
  speedBonus?: boolean
  liveVoteBars?: boolean
  shuffle?: boolean
  lateJoin?: boolean
  /** Two Truths and a Lie: off = play the pack's ready-made statements. */
  playerStatements?: boolean
}

/** Game setup switches are named by their visible label (plus hint). */
export async function setSwitch(page: Page, label: string, on: boolean) {
  const control = page.getByRole('switch', { name: new RegExp(`^${escapeRegExp(label)}`) })
  if ((await control.getAttribute('aria-checked')) !== String(on)) await control.click()
  await expect(control).toHaveAttribute('aria-checked', String(on))
}

export async function chooseOption(page: Page, label: string, option: string) {
  const select = page.getByRole('combobox', { name: label, exact: true })
  await select.click()
  await page.getByRole('option', { name: option, exact: true }).click()
  await expect(select).toContainText(option)
}

/** Host: configure a game on /games/:mode, open the lobby, return its id and PIN. */
export async function createGame(page: Page, modeId: string, o: GameOptions = {}) {
  await page.goto(`/games/${modeId}`)
  const create = page.getByRole('button', { name: 'Create game & open lobby' })
  await expect(create).toBeEnabled() // a pack is selected once packs load
  if (o.pack) {
    const card = page.getByRole('button', { name: o.pack })
    await card.click()
    await expect(card).toHaveAttribute('aria-pressed', 'true')
  }
  if (o.title) await page.getByLabel('Game title').fill(o.title)
  if (o.playerStatements !== undefined) await setSwitch(page, 'Players write their own statements', o.playerStatements)
  if (o.rounds !== undefined) {
    if (o.rounds === 'max') await setSlider(page, 'Number of questions', 'End')
    else await setSlider(page, 'Number of questions', 'Home', o.rounds === 'min' ? 0 : o.rounds - 1)
  }
  if (o.shortWriting) await setSlider(page, 'Writing time', 'Home')
  if (o.durationSeconds !== undefined) await setSlider(page, 'Time per question', 'Home', (o.durationSeconds - 5) / 5)
  if (o.readSeconds !== undefined) {
    await setSlider(page, 'Get-ready time', 'Home', o.readSeconds)
  } else if (!o.keepGetReady) {
    await setSlider(page, 'Get-ready time', 'Home')
    await expect(page.getByText('Off', { exact: true })).toBeVisible()
  }
  if (o.leaderboard) await chooseOption(page, 'Leaderboard', o.leaderboard)
  if (o.teams) await chooseOption(page, 'Teams', o.teams)
  if (o.speedBonus !== undefined) await setSwitch(page, 'Speed bonus', o.speedBonus)
  if (o.liveVoteBars !== undefined) await setSwitch(page, 'Live vote bars', o.liveVoteBars)
  if (o.shuffle !== undefined) await setSwitch(page, 'Shuffle questions', o.shuffle)
  if (o.lateJoin !== undefined) await setSwitch(page, 'Allow late joiners', o.lateJoin)
  await create.click()
  await expect(page).toHaveURL(/\/lobby\//)
  const sessionId = new URL(page.url()).pathname.split('/').pop()!
  const pin = await readPin(page)
  return { sessionId, pin }
}

export interface Player {
  context: BrowserContext
  page: Page
  nickname: string
}

/** Player: join from a fresh phone-sized browser (typing the PIN, or via the QR/join link). */
export async function joinAsPlayer(browser: Browser, pin: string, nickname: string, via: 'pin' | 'link' = 'pin'): Promise<Player> {
  const context = await newPhone(browser)
  const page = await context.newPage()
  if (via === 'link') {
    await page.goto(`/join?pin=${pin}`)
  } else {
    await page.goto('/join')
    await page.getByLabel('Game PIN').fill(pin)
    await page.getByRole('button', { name: 'Enter' }).click()
  }
  await page.getByLabel('Nickname', { exact: true }).fill(nickname)
  await page.getByRole('button', { name: "Let's play!" }).click()
  await expect(page).toHaveURL(/\/lobby\//)
  await expect(page.getByText(/Waiting for the host/)).toBeVisible()
  return { context, page, nickname }
}

/** Host: wait until `count` players are in the lobby, then start. Players follow to /play. */
export async function startGame(host: Page, players: Player[]) {
  await expect(host.getByText(`${players.length} ready to play`)).toBeVisible()
  await host.getByRole('button', { name: 'Start game' }).click()
  await expect(host).toHaveURL(/\/host\//)
  for (const p of players) await expect(p.page).toHaveURL(/\/play\//)
}

/** The answer the host can privately peek at during a round. */
export async function peekAnswer(host: Page): Promise<string> {
  await host.getByRole('button', { name: 'Peek answer (only you)' }).click()
  const value = host.getByRole('button', { name: 'Hide answer' }).locator('xpath=following-sibling::span[1]')
  await expect(value).toBeVisible()
  return (await value.textContent())!.trim()
}

/** Who Am I / Guess the Emoji: type a guess and submit it. */
export async function guess(page: Page, text: string) {
  await page.getByLabel('Your guess').fill(text)
  await page.getByRole('button', { name: 'Submit guess' }).click()
}

/** The +points badge and message a player sees when a round is revealed. */
export async function revealMessage(page: Page): Promise<string> {
  const msg = page.getByText(
    /^(Nice one!|Thanks for voting!|Not this time — keep going!|You missed this one — no penalty!|Your statements kept them guessing!|They saw right through you!|Nobody voted on your statements this time\.)$/,
  )
  await expect(msg).toBeVisible()
  return (await msg.textContent())!.trim()
}

/** Host: end the game from the last reveal and land on the final results. */
export async function finish(host: Page) {
  await host.getByRole('button', { name: 'Final results' }).click()
  await expect(host).toHaveURL(/\/results\//)
  await expect(host.getByText('Final results').first()).toBeVisible()
}

/** Every player's phone moves to the final results and lists them. */
export async function expectResultsFor(players: Player[]) {
  for (const p of players) {
    await expect(p.page).toHaveURL(/\/results\//, { timeout: 30_000 })
    await expect(p.page.getByText('Final results').first()).toBeVisible()
    await expect(p.page.getByRole('region', { name: 'Final standings' })).toContainText(p.nickname)
  }
}

export async function closeAll(...contexts: (BrowserContext | undefined)[]) {
  for (const c of contexts) await c?.close().catch(() => {})
}

export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
