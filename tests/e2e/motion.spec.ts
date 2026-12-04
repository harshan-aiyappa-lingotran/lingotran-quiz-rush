/**
 * The app with animations on. The other suites run with reduced motion, which
 * skips most animation, so they missed two bugs this file guards: a page left
 * blank after a sidebar click (its fade-in stuck at zero) and a phone's
 * answers fading out right after a tap. It also checks that lobby names fit,
 * and that results and the winner podium end fully visible. Played as Rapid Fire.
 */
import { expect, test, type Browser, type Locator } from '@playwright/test'
import {
  CAN_RUN,
  PHONE,
  SKIP_REASON,
  blockNetlifyBadge,
  closeAll,
  createGame,
  createHost,
  deleteHosts,
  leftoverRows,
  signInOnce,
  startGame,
  type Player,
  type TestHost,
} from './helpers'

const MOTION = { reducedMotion: 'no-preference' } as const

/** How visible an element looks: its own opacity times every ancestor's. */
const shownOpacity = (l: Locator) =>
  l.evaluate((el) => {
    let o = 1
    for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity)
    return o
  })

/** On screen and, once its animation ends, fully opaque (Playwright counts opacity 0 as visible). */
async function expectFullyShown(l: Locator) {
  await expect(l).toBeVisible()
  await expect.poll(() => shownOpacity(l), { timeout: 3000, message: 'fully opaque once animated in' }).toBeGreaterThan(0.99)
}

async function joinWithMotion(browser: Browser, pin: string, nickname: string): Promise<Player> {
  const context = await browser.newContext({ ...PHONE, ...MOTION })
  await blockNetlifyBadge(context)
  const page = await context.newPage()
  await page.goto(`/join?pin=${pin}`)
  await page.getByLabel('Nickname', { exact: true }).fill(nickname)
  await page.getByRole('button', { name: "Let's play!" }).click()
  await expect(page).toHaveURL(/\/lobby\//)
  await expect(page.getByText(/Waiting for the host/)).toBeVisible()
  return { context, page, nickname }
}

test.describe('with animations on', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  test.beforeAll(async ({ browser }) => {
    host = await createHost('motion')
    await signInOnce(browser, host)
  })
  test.afterAll(async () => {
    await deleteHosts([host])
    if (host) expect(await leftoverRows([host.id])).toEqual({ sessions: 0, packs: 0 })
  })

  test('pages, answers, results and the podium end fully visible', async ({ browser }) => {
    test.setTimeout(180_000)
    const hc = await browser.newContext({ storageState: host.storageState, viewport: { width: 1440, height: 900 }, ...MOTION })
    await blockNetlifyBadge(hc)
    const h = await hc.newPage()
    let ann: Player | undefined
    let bart: Player | undefined
    try {
      // Sidebar: the next page fades in fully, and only once.
      await h.goto('/dashboard')
      await expectFullyShown(h.getByRole('heading', { level: 1 }))
      await h.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Content & packs' }).click()
      await expectFullyShown(h.getByRole('heading', { level: 1, name: 'Content & packs' }))
      await expect(h.getByRole('heading', { level: 1 })).toHaveCount(1)

      // Lobby: full names fit on the big screen.
      const { pin } = await createGame(h, 'rapid-fire', { title: 'E2E Motion', rounds: 1 })
      ann = await joinWithMotion(browser, pin, 'Annabelle Long')
      bart = await joinWithMotion(browser, pin, 'Bartholomew')
      for (const p of [ann, bart]) {
        const name = h.getByRole('list', { name: 'Players' }).getByText(p.nickname, { exact: true })
        await expectFullyShown(name)
        expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth), `${p.nickname} is not cut off`).toBe(true)
      }
      await startGame(h, [ann, bart])

      // A phone: the tapped answer locks in and every answer stays on screen.
      // (Only Annabelle answers, so the question waits for "Reveal now".)
      const answers = ann.page.getByRole('button', { pressed: false })
      await expect(answers.first()).toBeEnabled({ timeout: 30_000 })
      await answers.first().click()
      await expect(ann.page.getByText('Answer locked in! Fingers crossed.')).toBeVisible()
      await ann.page.waitForTimeout(500) // past the lock-in pop
      const tiles = await ann.page.locator('main button[aria-pressed]').all()
      expect(tiles.length).toBeGreaterThan(1)
      for (const tile of tiles) expect(await shownOpacity(tile), 'answer tile still on screen').toBeGreaterThan(0.4)

      // Reveal: the big screen and the phone both show the results fully.
      await h.getByRole('button', { name: 'Reveal now' }).click()
      await expectFullyShown(h.getByText('Question 1 results'))
      await expectFullyShown(ann.page.getByText(/^(Nice one!|Not this time — keep going!)$/))

      // Final results: the podium rises and both names end fully visible.
      await h.getByRole('button', { name: 'Final results' }).click()
      await expect(ann.page).toHaveURL(/\/results\//, { timeout: 30_000 })
      const podium = ann.page.getByLabel('Winner podium')
      for (const p of [ann, bart]) await expectFullyShown(podium.getByText(p.nickname, { exact: true }))
    } finally {
      await closeAll(hc, ann?.context, bart?.context)
    }
  })
})
