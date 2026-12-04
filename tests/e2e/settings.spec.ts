/**
 * Game setup options, each checked by what the host and the players then see:
 * teams (2, 3 and 4), when scores are shown (always, after each reveal, only at
 * the end), speed bonus off, shuffled questions, late joiners on and off, live
 * vote bars on and off, the get-ready countdown, a short round that ends on the
 * clock, Two Truths with the pack's statements, and the writing time running out.
 *
 * The game modes themselves are played in modes.spec.ts and controls.spec.ts.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  CAN_RUN,
  SKIP_REASON,
  closeAll,
  createGame,
  createHost,
  deleteHosts,
  expectResultsFor,
  finish,
  joinAsPlayer,
  leftoverRows,
  newBigScreen,
  newPhone,
  openAsHost,
  peekAnswer,
  revealMessage,
  signInOnce,
  startGame,
  type Player,
  type TestHost,
} from './helpers'

/** The lobby's summary chips show what the host chose. */
async function expectChips(host: Page, chips: string[]) {
  for (const chip of chips) await expect(host.getByText(chip, { exact: true })).toBeVisible()
}

/** Answer buttons on a phone, in on-screen order (A, B, C, D). */
const choices = (page: Page) => page.getByRole('button', { pressed: false })

/** Rapid Fire: index of the right option, from the host's private peek ("B — Hola"). */
async function rightOption(host: Page): Promise<number> {
  const peek = await peekAnswer(host)
  const letter = peek.match(/^([ABCD]) — /)?.[1]
  expect(letter, `peeked answer "${peek}"`).toBeTruthy()
  // Hide it again, so it isn't left on the host's screen.
  await host.getByRole('button', { name: 'Hide answer' }).click()
  return 'ABCD'.indexOf(letter!)
}

/** A player who joins after the game has started goes straight into it. */
async function joinMidGame(browser: Browser, pin: string, nickname: string): Promise<Player> {
  const context = await newPhone(browser)
  const page = await context.newPage()
  await page.goto(`/join?pin=${pin}`)
  await page.getByLabel('Nickname', { exact: true }).fill(nickname)
  await page.getByRole('button', { name: "Let's play!" }).click()
  await expect(page).toHaveURL(/\/play\//)
  return { context, page, nickname }
}

test.describe('game setup options', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  test.beforeAll(async ({ browser }) => {
    host = await createHost('settings')
    await signInOnce(browser, host)
  })
  test.afterAll(async () => {
    await deleteHosts([host])
    if (host) expect(await leftoverRows([host.id]), 'games and packs are deleted with the host').toEqual({ sessions: 0, packs: 0 })
  })

  test('Rapid Fire: 2 teams, live scores, no speed bonus, shuffled questions, a late joiner', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    // A pack without discussion rounds, so every shuffled round has an answer to peek at.
    const { sessionId, pin } = await createGame(h, 'rapid-fire', {
      pack: /General Knowledge Blitz/,
      rounds: 2,
      durationSeconds: 60,
      teams: '2 teams',
      leaderboard: 'Always visible',
      speedBonus: false,
      shuffle: true,
    })
    await expectChips(h, ['2 questions', '60s per question', '2 teams', 'Live scores'])
    const ava = await joinAsPlayer(browser, pin, 'Ava Team')
    const ben = await joinAsPlayer(browser, pin, 'Ben Team')
    // Players are dealt into teams in the order they join.
    await expect(ava.page.getByText('Blue Comets', { exact: true })).toBeVisible()
    await expect(ben.page.getByText('Violet Volts', { exact: true })).toBeVisible()
    await startGame(h, [ava, ben])

    // "Always visible": the big-screen scoreboard is up before anything is revealed.
    const board = await hc.newPage()
    await board.goto(`/leaderboard/${sessionId}`)
    await expect(board.getByRole('region', { name: 'Leaderboard' })).toBeVisible()
    await expect(board.getByRole('region', { name: 'Team scores' })).toBeVisible()

    // Round 1. No speed bonus: a right answer is worth exactly 100, however fast.
    let right = await rightOption(h)
    await choices(ava.page).nth(right).click()
    await choices(ben.page).nth((right + 1) % 4).click()
    await expect(h.getByText('Question 1 results')).toBeVisible()
    await expect(ava.page.getByText('+100', { exact: true })).toBeVisible()
    expect(await revealMessage(ava.page)).toBe('Nice one!')
    expect(await revealMessage(ben.page)).toBe('Not this time — keep going!')
    await expect(h.getByRole('region', { name: 'Team scores' })).toBeVisible()

    // Late joiners are allowed (the default): Cal joins between rounds and plays round 2.
    const cal = await joinMidGame(browser, pin, 'Cal Late')
    await h.getByRole('button', { name: 'Next question' }).click()
    await expect(h.getByText('Question 2 of 2').first()).toBeVisible()
    right = await rightOption(h)
    await choices(cal.page).nth(right).click()
    await expect(cal.page.getByText('Answer locked in! Fingers crossed.')).toBeVisible()
    await choices(ava.page).nth(right).click()
    await expect(ava.page.getByText('Answer locked in! Fingers crossed.')).toBeVisible()
    await h.getByRole('button', { name: 'Reveal now' }).click() // Ben sits this one out
    await expect(h.getByText('Question 2 results')).toBeVisible()
    expect(await revealMessage(cal.page)).toBe('Nice one!')
    await expect(cal.page.getByText('+100', { exact: true })).toBeVisible()
    expect(await revealMessage(ben.page)).toBe('You missed this one — no penalty!')

    await finish(h)
    await expect(h.getByRole('heading', { level: 1 })).toContainText('Ava Team wins!')
    await expect(h.getByRole('region', { name: 'Team scores' })).toBeVisible()
    await expectResultsFor([ava, ben, cal])
    await expect(ava.page.getByText(/You finished 1st with 200 points/)).toBeVisible()
    await closeAll(hc, ava.context, ben.context, cal.context)
  })

  test('This or That: scores only at the end, get-ready countdown, 10-second rounds, no vote bars, no late joiners', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { sessionId, pin } = await createGame(h, 'this-or-that', {
      rounds: 'min',
      readSeconds: 8, // long enough to still be counting down when the phones arrive (they poll every 2 s)
      durationSeconds: 10,
      leaderboard: 'Only at the end',
      liveVoteBars: false,
      lateJoin: false,
    })
    await expectChips(h, ['1 question', '10s per question', 'Solo play', 'Scores at the end'])
    const ava = await joinAsPlayer(browser, pin, 'Ava Clock')
    const ben = await joinAsPlayer(browser, pin, 'Ben Clock')
    await startGame(h, [ava, ben])

    // The get-ready countdown comes first, then the two choices.
    await expect(ava.page.getByText('Get ready…')).toBeVisible()
    const first = choices(ava.page).first()
    await expect(first).toBeEnabled()
    await first.click()
    await expect(ava.page.getByText('Vote locked in! Watch the room decide…')).toBeVisible()

    // No live vote bars: while voting is open, the host's screen shows no split.
    await expect(h.getByText('1 / 2 answered')).toBeVisible()
    await expect(h.getByText(/^\d+ votes?$/)).toHaveCount(0)

    // Late joining is off: once the game has started, the PIN admits nobody new.
    const late = await (await newPhone(browser)).newPage()
    await late.goto(`/join?pin=${pin}`)
    await expect(late.getByRole('alert')).toContainText('not accepting new players')

    // Ben never votes: the round ends on the clock and reveals itself.
    await expect(h.getByText('Question 1 results')).toBeVisible({ timeout: 25_000 })
    expect(await revealMessage(ava.page)).toBe('Thanks for voting!')
    expect(await revealMessage(ben.page)).toBe('You missed this one — no penalty!')

    // Scores only at the end: not on phones or a signed-out big screen until the game is over.
    // The setting is about what players see; the host's own browser always shows the scores.
    await expect(ava.page.getByText('Top players')).toBeHidden()
    const bigScreen = await newBigScreen(browser)
    const board = await bigScreen.newPage()
    await board.goto(`/leaderboard/${sessionId}`)
    await expect(board.getByText('The host will reveal the leaderboard at the end.')).toBeVisible()
    const hostBoard = await hc.newPage()
    await hostBoard.goto(`/leaderboard/${sessionId}`)
    await expect(hostBoard.getByRole('region', { name: 'Leaderboard' })).toBeVisible()
    await hostBoard.close()

    await finish(h)
    await expect(board.getByRole('region', { name: 'Leaderboard' })).toBeVisible({ timeout: 30_000 })
    await expectResultsFor([ava, ben])
    await closeAll(hc, ava.context, ben.context, late.context(), bigScreen)
  })

  test('Would You Rather: live vote bars and scores after each reveal (the defaults)', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { sessionId, pin } = await createGame(h, 'would-you-rather', { rounds: 'min', durationSeconds: 60 })
    await expectChips(h, ['1 question', 'Scores after reveals'])
    const ava = await joinAsPlayer(browser, pin, 'Ava Bars')
    const ben = await joinAsPlayer(browser, pin, 'Ben Bars')
    await startGame(h, [ava, ben])

    const bigScreen = await newBigScreen(browser)
    const board = await bigScreen.newPage()
    await board.goto(`/leaderboard/${sessionId}`)
    await expect(board.getByText('The leaderboard appears after each reveal.')).toBeVisible()

    // Live vote bars: the host's screen shows the split while voting is still open.
    await choices(ava.page).first().click()
    await expect(h.getByText('1 vote', { exact: true })).toBeVisible()
    await expect(h.getByText('0 votes', { exact: true })).toBeVisible()
    await choices(ben.page).nth(1).click()

    await expect(h.getByText('Question 1 results')).toBeVisible()
    await expect(ava.page.getByText('Top players')).toBeVisible()
    await expect(board.getByRole('region', { name: 'Leaderboard' })).toBeVisible({ timeout: 30_000 })
    await finish(h)
    await expectResultsFor([ava, ben])
    await closeAll(hc, ava.context, ben.context, bigScreen)
  })

  for (const [teams, names] of [
    ['3 teams', ['Blue Comets', 'Violet Volts', 'Coral Crushers']],
    ['4 teams', ['Blue Comets', 'Violet Volts', 'Coral Crushers', 'Mint Mavericks']],
  ] as const) {
    test(`${teams}: players are dealt into the teams in join order`, async ({ browser }) => {
      const { context: hc, page: h } = await openAsHost(browser, host)
      const { pin } = await createGame(h, 'this-or-that', { teams })
      await expectChips(h, [teams])
      const players: Player[] = []
      for (const [i, team] of names.entries()) {
        const p = await joinAsPlayer(browser, pin, `Player ${i + 1}`)
        await expect(p.page.getByText(team, { exact: true })).toBeVisible()
        players.push(p)
      }
      // The host's lobby lists each player's team.
      for (const team of names) await expect(h.getByText(team, { exact: true })).toBeVisible()
      await h.getByRole('button', { name: 'Cancel game' }).click()
      await expect(h).toHaveURL(/\/dashboard/)
      await closeAll(hc, ...players.map((p) => p.context))
    })
  }

  test("Two Truths and a Lie with the pack's statements: no writing, everyone votes", async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { pin } = await createGame(h, 'two-truths-and-a-lie', { playerStatements: false, rounds: 'min', durationSeconds: 60 })
    await expectChips(h, ['1 question', '60s per question'])
    const ava = await joinAsPlayer(browser, pin, 'Ava Pack')
    const ben = await joinAsPlayer(browser, pin, 'Ben Pack')
    await startGame(h, [ava, ben])

    // Straight to voting: nobody writes, and nobody is the author.
    for (const p of [ava, ben]) await expect(p.page.getByRole('heading', { name: 'Which one is the lie?' })).toBeVisible()
    const peek = await peekAnswer(h)
    const lie = Number(peek.match(/^Statement (\d) is the lie$/)?.[1]) - 1
    expect(lie, `peeked answer "${peek}"`).toBeGreaterThanOrEqual(0)
    await choices(ava.page).nth(lie).click()
    await choices(ben.page).nth((lie + 1) % 3).click()

    await expect(h.getByText('Question 1 results')).toBeVisible()
    await expect(h.getByText('1 spotted the lie · 1 was fooled')).toBeVisible()
    expect(await revealMessage(ava.page)).toBe('Nice one!')
    expect(await revealMessage(ben.page)).toBe('Not this time — keep going!')
    await finish(h)
    await expectResultsFor([ava, ben])
    await closeAll(hc, ava.context, ben.context)
  })

  test('Two Truths and a Lie: when writing time runs out, voting starts with the statements written', async ({ browser }) => {
    test.setTimeout(180_000)
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { pin } = await createGame(h, 'two-truths-and-a-lie', { shortWriting: true, durationSeconds: 60 })
    await expectChips(h, ['1 min to write'])
    const ava = await joinAsPlayer(browser, pin, 'Ava Writes')
    const ben = await joinAsPlayer(browser, pin, 'Ben Idle')
    await startGame(h, [ava, ben])

    await expect(h.getByText('0 / 2 submitted')).toBeVisible()
    const statements = ['I have run a marathon', 'I play the cello', 'I have walked on the moon']
    for (const [i, text] of statements.entries()) await ava.page.getByLabel(`Statement ${i + 1}`, { exact: true }).fill(text)
    await ava.page.getByRole('button', { name: 'Mark statement 3 as the lie' }).click()
    await ava.page.getByRole('button', { name: 'Submit statements' }).click()
    await expect(h.getByText('1 / 2 submitted')).toBeVisible()

    // Ben never submits. When the minute is up, voting starts by itself with Ava's statements.
    await expect(h.getByText('Question 1 of 1').first()).toBeVisible({ timeout: 90_000 })
    await expect(ava.page.getByText('These are yours!')).toBeVisible()
    await expect(ben.page.getByRole('heading', { name: 'Which one is the lie?' })).toBeVisible()
    await ben.page.getByRole('button', { name: /I have walked on the moon/ }).click()

    await expect(h.getByText('Question 1 results')).toBeVisible()
    expect(await revealMessage(ben.page)).toBe('Nice one!')
    expect(await revealMessage(ava.page)).toBe('They saw right through you!')
    await finish(h)
    await expectResultsFor([ava, ben])
    await closeAll(hc, ava.context, ben.context)
  })
})
