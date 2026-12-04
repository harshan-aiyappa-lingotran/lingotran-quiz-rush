/**
 * The lobby and the host's controls, with the player-side use cases around
 * them: join validation, joining from the QR link, duplicate nicknames,
 * removal, leaving, rejoining, reloading mid-game, pause/resume, reveal now,
 * creativity bonus, ending early, cancelling from the lobby and another host
 * trying to open someone else's game. Played as Would You Rather.
 */
import { expect, test } from '@playwright/test'
import {
  CAN_RUN,
  PHONE,
  SKIP_REASON,
  closeAll,
  createGame,
  createHost,
  deleteHosts,
  expectClearOfBadge,
  joinAsPlayer,
  leftoverRows,
  newPhone,
  openAsHost,
  revealMessage,
  signInOnce,
  simulateNetlifyBadge,
  startGame,
  type Player,
  type TestHost,
} from './helpers'

test.describe('lobby and host controls', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  let otherHost: TestHost
  test.beforeAll(async ({ browser }) => {
    host = await createHost('controls')
    otherHost = await createHost('intruder')
    await signInOnce(browser, host)
    await signInOnce(browser, otherHost)
  })
  test.afterAll(async () => {
    await deleteHosts([host, otherHost])
    if (host) expect(await leftoverRows([host.id, otherHost.id])).toEqual({ sessions: 0, packs: 0 })
  })

  test('full lobby-to-results run with every host control', async ({ browser }) => {
    test.setTimeout(300_000) // five phones, three rounds and several cross-device checks
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { sessionId, pin } = await createGame(h, 'would-you-rather', { title: 'E2E Controls', rounds: 3, keepGetReady: true })

    // --- Lobby: everything a room needs to join ---
    await expect(h.getByRole('heading', { name: 'E2E Controls' })).toBeVisible()
    await expect(h.getByRole('img', { name: 'QR code to join the game' })).toBeVisible()
    await expect(h.getByRole('button', { name: new RegExp(`/join\\?pin=${pin}`) })).toBeVisible()
    await expect(h.getByText('3 questions')).toBeVisible()
    await expect(h.getByText('Waiting for players…')).toBeVisible()
    await expect(h.getByRole('button', { name: 'Start game' })).toBeDisabled()

    // Another host cannot open this lobby.
    const { context: ic, page: intruder } = await openAsHost(browser, otherHost)
    await intruder.goto(`/lobby/${sessionId}`)
    await expect(intruder.getByText('This is not your game')).toBeVisible()
    await closeAll(ic)

    // --- Cara: types the PIN and trips every nickname rule first ---
    const cc = await newPhone(browser)
    const cara = await cc.newPage()
    await cara.goto('/join')
    await cara.getByLabel('Game PIN').fill(pin)
    await cara.getByRole('button', { name: 'Enter' }).click()
    await expect(cara.getByRole('heading', { name: 'E2E Controls' })).toBeVisible()
    await expect(cara.getByText('0 players in the room')).toBeVisible()
    const nick = cara.getByLabel('Nickname', { exact: true })
    const play = cara.getByRole('button', { name: "Let's play!" })
    await expect(play).toBeDisabled()
    await nick.fill('A')
    await expect(cara.getByText('At least 2 characters')).toBeVisible()
    await expect(play).toBeDisabled()
    await nick.fill('<b>Cara')
    await expect(cara.getByText('No special symbols like < > @ # $')).toBeVisible()
    await nick.fill('   ')
    await expect(play).toBeDisabled()
    await nick.fill('Cara Controls')
    await cara.getByRole('radio', { name: 'Panda' }).click()
    await expect(cara.getByRole('radio', { name: 'Panda' })).toHaveAttribute('aria-checked', 'true')
    await play.click()
    await expect(cara).toHaveURL(/\/lobby\//)
    await expect(cara.getByText('You\'re in!')).toBeVisible()

    // --- Dev: arrives from the QR link; the same name (other case/spacing) is taken ---
    const dc = await newPhone(browser)
    const dev = await dc.newPage()
    await dev.goto(`/join?pin=${pin}`)
    await expect(dev.getByRole('heading', { name: 'E2E Controls' })).toBeVisible()
    await dev.getByLabel('Nickname', { exact: true }).fill('cara   CONTROLS')
    await dev.getByRole('button', { name: "Let's play!" }).click()
    await expect(dev.getByRole('alert')).toHaveText('Someone already has that nickname — try another one.')
    await dev.getByLabel('Nickname', { exact: true }).fill('Dev Controls')
    await dev.getByRole('button', { name: "Let's play!" }).click()
    await expect(dev).toHaveURL(/\/lobby\//)

    const players = h.getByRole('list', { name: 'Players' })
    await expect(players).toContainText('Cara Controls')
    await expect(players).toContainText('Dev Controls')
    await expect(h.getByText('2 ready to play')).toBeVisible()

    // --- The host removes a player; that phone is told why ---
    const eve = await joinAsPlayer(browser, pin, 'Eve Removed')
    await expect(h.getByText('3 ready to play')).toBeVisible()
    await h.getByRole('button', { name: 'Remove Eve Removed' }).click()
    await expect(h.getByText('Player removed')).toBeVisible()
    await expect(h.getByText('2 ready to play')).toBeVisible()
    await expect(eve.page.getByRole('heading', { name: 'The host removed you from this game.' })).toBeVisible({ timeout: 30_000 })
    await expect(eve.page.getByRole('link', { name: 'Join a game' })).toBeVisible()

    // --- A player leaves on their own ---
    const finn = await joinAsPlayer(browser, pin, 'Finn Leaves')
    await expect(h.getByText('3 ready to play')).toBeVisible()
    await finn.page.getByRole('button', { name: 'Leave game' }).click()
    await expect(finn.page).toHaveURL(/\/join/)
    await expect(finn.page.getByText('You left the game')).toBeVisible()
    await expect(h.getByText('2 ready to play')).toBeVisible({ timeout: 30_000 })
    await expect(players).not.toContainText('Finn Leaves')

    // --- Dev re-opens the join link: the saved seat is offered back ---
    await dev.goto(`/join?pin=${pin}`)
    await dev.getByRole('button', { name: 'Rejoin as Dev Controls' }).click()
    await expect(dev).toHaveURL(/\/lobby\//)
    await expect(dev.getByText(/Waiting for the host/)).toBeVisible()

    const room: Player[] = [
      { context: cc, page: cara, nickname: 'Cara Controls' },
      { context: dc, page: dev, nickname: 'Dev Controls' },
    ]
    await startGame(h, room)

    // --- Round 1: pause and resume, then reveal before anyone votes ---
    await expect(h.getByText('Question 1 of 3').first()).toBeVisible()
    await h.getByRole('button', { name: 'Pause' }).click()
    await expect(h.getByRole('heading', { name: 'Game paused' })).toBeVisible()
    await expect(cara.getByRole('heading', { name: 'Paused' })).toBeVisible({ timeout: 30_000 })
    await h.getByRole('button', { name: 'Resume' }).click()
    await expect(h.getByText('Back in action!')).toBeVisible()
    await expect(cara.getByRole('heading', { name: 'Paused' })).toBeHidden({ timeout: 30_000 })

    await h.getByRole('button', { name: 'Reveal now' }).click()
    await expect(h.getByText('Question 1 results')).toBeVisible()
    expect(await revealMessage(cara)).toBe('You missed this one — no penalty!')

    // --- Creativity bonus lands on the player's phone ---
    await h.getByRole('button', { name: 'Award bonus to Cara Controls' }).click()
    await h.getByRole('dialog', { name: /Creativity bonus/ }).getByRole('button', { name: '+10', exact: true }).click()
    await expect(h.getByText('Bonus awarded')).toBeVisible()
    await expect(cara.getByLabel('10 points', { exact: true })).toBeVisible({ timeout: 30_000 })

    // --- Round 2: a phone reloads mid-round and is still in the game ---
    await h.getByRole('button', { name: 'Next question' }).click()
    await expect(h.getByText('Question 2 of 3').first()).toBeVisible()
    await dev.reload()
    await expect(dev.getByText(/Question 2\/3/)).toBeVisible()
    for (const [p, i] of [[cara, 0], [dev, 1]] as const) {
      const option = p.getByRole('button', { pressed: false }).nth(i)
      await expect(option).toBeEnabled({ timeout: 30_000 })
      await option.click()
    }
    await expect(h.getByText('Question 2 results')).toBeVisible()

    // --- The public big-screen leaderboard shows scores after a reveal ---
    const bc = await browser.newContext()
    const board = await bc.newPage()
    await board.goto(`/leaderboard/${sessionId}`)
    await expect(board.getByRole('heading', { name: 'E2E Controls' })).toBeVisible()
    await expect(board.getByRole('region', { name: 'Leaderboard' })).toContainText('Cara Controls')
    await closeAll(bc)

    // --- Round 3: a late joiner goes straight into the game, then the host ends early ---
    await h.getByRole('button', { name: 'Next question' }).click()
    await expect(h.getByText('Question 3 of 3').first()).toBeVisible()
    const hal = await (async () => {
      const ctx = await newPhone(browser)
      const page = await ctx.newPage()
      await page.goto(`/join?pin=${pin}`)
      await page.getByLabel('Nickname', { exact: true }).fill('Hal Late')
      await page.getByRole('button', { name: "Let's play!" }).click()
      await expect(page).toHaveURL(/\/play\//, { timeout: 30_000 })
      await expect(page.getByText(/Question 3\/3/)).toBeVisible()
      return { context: ctx, page, nickname: 'Hal Late' } satisfies Player
    })()
    room.push(hal)
    await h.getByRole('button', { name: 'End', exact: true }).click()
    await expect(h.getByRole('alertdialog', { name: 'End this game now?' })).toBeVisible()
    await h.getByRole('button', { name: 'End game' }).click()
    await expect(h).toHaveURL(/\/results\//)
    await expect(h.getByText('Most Creative')).toBeVisible()
    for (const p of room) {
      await expect(p.page).toHaveURL(/\/results\//, { timeout: 30_000 })
      await expect(p.page.getByRole('region', { name: 'Final standings' })).toContainText(p.nickname)
    }

    // The finished game is listed on the host's dashboard.
    await h.goto('/dashboard')
    await expect(h.getByRole('link', { name: /E2E Controls/ })).toBeVisible()
    await closeAll(hc, cc, dc, eve.context, finn.context, hal.context)
  })

  test('cancelling from the lobby sends players to the closed game', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { pin } = await createGame(h, 'would-you-rather', { rounds: 'min', title: 'E2E Cancelled' })
    const gus = await joinAsPlayer(browser, pin, 'Gus Waits')
    await expect(h.getByText('1 ready to play')).toBeVisible()
    await h.getByRole('button', { name: 'Cancel game' }).click()
    await expect(h).toHaveURL(/\/dashboard/)
    await expect(gus.page).toHaveURL(/\/results\//, { timeout: 30_000 })
    await expect(gus.page.getByText(/cancelled/)).toBeVisible()
    // The PIN no longer admits anyone.
    const late = await (await newPhone(browser)).newPage()
    await late.goto('/join')
    await late.getByLabel('Game PIN').fill(pin)
    await late.getByRole('button', { name: 'Enter' }).click()
    await expect(late.getByRole('alert')).toBeVisible()
    await closeAll(hc, gus.context, late.context())
  })

  test('cancelling from the lobby always returns the host to the dashboard', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    await createGame(h, 'would-you-rather', { rounds: 'min' })
    await h.getByRole('button', { name: 'Cancel game' }).click()
    await expect(h).toHaveURL(/\/dashboard/)
    await h.waitForTimeout(3000)
    await expect(h).toHaveURL(/\/dashboard/)
    await closeAll(hc)
  })

  // Netlify's Free plan shows a "Powered by Netlify" card in the bottom-right corner
  // of every page. Every bottom control must stay out from under it, on a small phone
  // (host and player) and on a laptop-sized host screen.
  test('no control sits under the Netlify badge corner', async ({ browser }) => {
    const small = { ...PHONE, viewport: { width: 360, height: 640 } }
    const hc = await browser.newContext({ ...small, storageState: host.storageState })
    await simulateNetlifyBadge(hc)
    const h = await hc.newPage()
    await h.goto('/games/would-you-rather')
    await expectClearOfBadge(h, h.getByRole('button', { name: 'Create game & open lobby' }))
    // A long round, so the checks below finish before it ends on its own.
    const { sessionId, pin } = await createGame(h, 'would-you-rather', { rounds: 'min', durationSeconds: 60 })

    const pc = await browser.newContext(small)
    await simulateNetlifyBadge(pc)
    const p = await pc.newPage()
    await p.goto(`/join?pin=${pin}`)
    await p.getByLabel('Nickname', { exact: true }).fill('Ivy Corner')
    await p.getByRole('button', { name: "Let's play!" }).click()
    await expect(p).toHaveURL(/\/lobby\//)
    await expectClearOfBadge(p, p.getByRole('button', { name: 'Leave game' }))

    await expect(h.getByText('1 ready to play')).toBeVisible()
    await expectClearOfBadge(h, h.getByRole('button', { name: 'Start game' }))
    await expectClearOfBadge(h, h.getByRole('button', { name: 'Cancel game' }))
    await h.getByRole('button', { name: 'Start game' }).click()
    await expect(h).toHaveURL(/\/host\//)
    await expect(p).toHaveURL(/\/play\//)
    const toolbar = h.getByRole('toolbar', { name: 'Host controls' })
    for (const name of ['Reveal now', 'Pause', 'End']) await expectClearOfBadge(h, toolbar.getByRole('button', { name, exact: true }))

    // A laptop-sized host screen: the centred control bar sits at the bottom edge.
    const lc = await browser.newContext({ viewport: { width: 1280, height: 720 }, storageState: host.storageState, reducedMotion: 'reduce' })
    await simulateNetlifyBadge(lc)
    const laptop = await lc.newPage()
    await laptop.goto(`/host/${sessionId}`)
    const bar = laptop.getByRole('toolbar', { name: 'Host controls' })
    for (const name of ['Reveal now', 'Pause', 'End']) await expectClearOfBadge(laptop, bar.getByRole('button', { name, exact: true }))
    await lc.close()

    await p.getByRole('button', { pressed: false }).first().click()
    await expect(h.getByText('Question 1 results')).toBeVisible()
    await h.getByRole('button', { name: 'Final results' }).click()
    await expect(h).toHaveURL(/\/results\//)
    await expectClearOfBadge(h, h.getByRole('link', { name: 'Host again' }))
    await expectClearOfBadge(h, h.getByRole('link', { name: 'Dashboard' }).last())
    await expect(p).toHaveURL(/\/results\//, { timeout: 30_000 })
    await expectClearOfBadge(p, p.getByRole('link', { name: 'Join another game' }))

    await p.goto(`/leaderboard/${sessionId}`)
    await expectClearOfBadge(p, p.getByRole('link', { name: 'See final results & awards' }))
    await closeAll(hc, pc)
  })
})
