/**
 * Every game mode, played through the real UI by one host (desktop) and two
 * players (phones): answering, early reveal once everyone has answered, the
 * reveal on host and phones, and the final results with awards.
 *
 * Would You Rather (the other poll mode) is played in controls.spec.ts.
 */
import { expect, test, type Browser } from '@playwright/test'
import {
  CAN_RUN,
  SKIP_REASON,
  closeAll,
  createGame,
  createHost,
  deleteHosts,
  escapeRegExp,
  expectResultsFor,
  finish,
  guess,
  joinAsPlayer,
  leftoverRows,
  openAsHost,
  peekAnswer,
  revealMessage,
  signInOnce,
  startGame,
  type TestHost,
} from './helpers'

/**
 * Two Truths and a Lie with player-written statements. Ben spots Ava's lie; Ava is
 * fooled by Ben's. Asserts the whole flow and returns the reveal messages that the
 * author-spotted and fooled-voter phones showed.
 */
async function playTwoTruths(browser: Browser, host: TestHost) {
  const { context: hc, page: h } = await openAsHost(browser, host)
  const { pin } = await createGame(h, 'two-truths-and-a-lie', { shortWriting: true })
  await expect(h.getByText('1 min to write')).toBeVisible()
  const ava = await joinAsPlayer(browser, pin, 'Ava Lie')
  const ben = await joinAsPlayer(browser, pin, 'Ben Lie')
  await startGame(h, [ava, ben])

  // --- Submissions phase ---
  await expect(h.getByRole('heading', { name: 'Write two truths and a lie!' })).toBeVisible()
  await expect(h.getByText('0 / 2 submitted')).toBeVisible()
  const statements: Record<string, string[]> = {
    'Ava Lie': ['I have climbed a volcano', 'I can juggle four balls', 'I once met a penguin'],
    'Ben Lie': ['I speak three languages', 'I grew up near the sea', 'I have never seen snow'],
  }
  for (const p of [ava, ben]) {
    for (let i = 0; i < 3; i++) await p.page.getByLabel(`Statement ${i + 1}`, { exact: true }).fill(statements[p.nickname]![i]!)
    await p.page.getByRole('button', { name: 'Mark statement 3 as the lie' }).click()
    await expect(p.page.getByText('Statement 3 is your lie — nobody else can see this')).toBeVisible()
    await p.page.getByRole('button', { name: 'Submit statements' }).click()
    await expect(p.page.getByRole('heading', { name: 'Statements submitted!' })).toBeVisible()
  }
  await expect(h.getByText('2 / 2 submitted')).toBeVisible()
  await h.getByRole('button', { name: 'Start voting' }).click()

  // --- One round per submitter: the author watches, the other player votes ---
  const seen = { spottedAuthor: '', fooledVoter: '' }
  for (let round = 1; round <= 2; round++) {
    await expect(h.getByText(`Question ${round} of 2`).first()).toBeVisible()
    const yours = ava.page.getByText('These are yours!')
    await expect(yours.or(ava.page.getByRole('heading', { name: 'Which one is the lie?' }))).toBeVisible()
    const authorIsAva = await yours.isVisible()
    const author = authorIsAva ? ava : ben
    const voter = authorIsAva ? ben : ava
    await expect(author.page.getByText('These are yours!')).toBeVisible()
    await expect(voter.page.getByRole('heading', { name: 'Which one is the lie?' })).toBeVisible()
    const pick = voter === ben ? statements['Ava Lie']![2]! : statements['Ben Lie']![0]!
    // The only eligible voter's vote reveals the round at once (no "locked in" pause).
    await voter.page.getByRole('button', { name: new RegExp(escapeRegExp(pick)) }).click()

    await expect(h.getByText(`Question ${round} results`)).toBeVisible()
    await expect(h.getByText('Written by', { exact: true })).toBeVisible()
    if (voter === ben) {
      await expect(h.getByText('1 spotted the lie · 0 were fooled')).toBeVisible()
      expect(await revealMessage(ben.page)).toBe('Nice one!')
      seen.spottedAuthor = await revealMessage(ava.page)
    } else {
      await expect(h.getByText('0 spotted the lie · 1 was fooled')).toBeVisible()
      expect(await revealMessage(ben.page)).toBe('Your statements kept them guessing!')
      seen.fooledVoter = await revealMessage(ava.page)
    }
    if (round === 1) await h.getByRole('button', { name: 'Next question' }).click()
  }

  await finish(h)
  await expect(h.getByText('Lie Detector')).toBeVisible()
  await expect(h.getByText('Master of Deception')).toBeVisible()
  await expectResultsFor([ava, ben])
  await closeAll(hc, ava.context, ben.context)
  return seen
}

test.describe('every game mode: 1 host + 2 players', () => {
  test.skip(!CAN_RUN, SKIP_REASON)
  let host: TestHost
  test.beforeAll(async ({ browser }) => {
    host = await createHost('modes')
    await signInOnce(browser, host)
  })
  test.afterAll(async () => {
    await deleteHosts([host])
    if (host) expect(await leftoverRows([host.id]), 'games and packs are deleted with the host').toEqual({ sessions: 0, packs: 0 })
  })

  test('This or That (poll): both vote, early reveal, results, public leaderboard', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)
    const { sessionId, pin } = await createGame(h, 'this-or-that', { rounds: 'min', title: 'E2E This or That' })
    const ava = await joinAsPlayer(browser, pin, 'Ava Poll')
    const ben = await joinAsPlayer(browser, pin, 'Ben Poll')
    await startGame(h, [ava, ben])

    for (const [p, i] of [[ava, 0], [ben, 1]] as const) {
      const option = p.page.getByRole('button', { pressed: false }).nth(i)
      await expect(option).toBeEnabled()
      await option.click()
      // The last vote reveals the round at once, so only the first voter sees the waiting state.
      if (p === ava) await expect(p.page.getByText('Vote locked in! Watch the room decide…')).toBeVisible()
    }

    // Everyone voted → the round reveals itself without the host.
    await expect(h.getByText('Question 1 results')).toBeVisible()
    for (const p of [ava, ben]) {
      await expect(p.page.getByText('+20', { exact: true })).toBeVisible()
      expect(await revealMessage(p.page)).toBe('Thanks for voting!')
      await expect(p.page.getByText("It's a perfect split! Time for a debate.")).toBeVisible()
      await expect(p.page.getByRole('button', { pressed: true })).toContainText('Your pick')
    }

    await finish(h)
    await expectResultsFor([ava, ben])

    // The big-screen leaderboard is public and links to the awards once the game is over.
    const board = await hc.newPage()
    await board.goto(`/leaderboard/${sessionId}`)
    await expect(board.getByRole('heading', { name: 'E2E This or That' })).toBeVisible()
    await expect(board.getByRole('region', { name: 'Leaderboard' })).toContainText('Ava Poll')
    await board.getByRole('link', { name: 'See final results & awards' }).click()
    await expect(board).toHaveURL(new RegExp(`/results/${sessionId}`))
    await closeAll(hc, ava.context, ben.context)
  })

  test('Rapid Fire (quiz) with a discussion round, from a pack built in Content', async ({ browser }) => {
    const { context: hc, page: h } = await openAsHost(browser, host)

    // --- Content: a pack with one quiz question and one discussion round ---
    await h.goto('/content?mode=rapid-fire')
    await h.getByRole('button', { name: 'New pack' }).click()
    const packDialog = h.getByRole('dialog', { name: 'Create a game pack' })
    await packDialog.getByLabel('Title', { exact: true }).fill('E2E Quiz Pack')
    await packDialog.getByRole('button', { name: 'Create pack' }).click()
    await expect(h.getByText('Pack created — now add some questions!')).toBeVisible()
    await expect(h.getByRole('region', { name: 'Pack E2E Quiz Pack' }).getByRole('heading', { name: 'E2E Quiz Pack' })).toBeVisible()

    await h.getByRole('button', { name: 'Add question' }).first().click()
    const editor = h.getByRole('dialog', { name: 'Add a question' })
    await editor.getByLabel('Question', { exact: true }).fill('Which word means hello in Spanish?')
    await editor.getByRole('textbox', { name: 'Option A' }).fill('Bonjour')
    await editor.getByRole('textbox', { name: 'Option B' }).fill('Hola')
    await editor.getByRole('textbox', { name: 'Option C' }).fill('Ciao')
    await editor.getByRole('textbox', { name: 'Option D' }).fill('Hallo')
    await editor.getByRole('radio', { name: 'Mark option B as correct' }).click()
    await editor.getByRole('button', { name: 'Add question' }).click()
    await expect(h.getByText('Question added')).toBeVisible()

    await h.getByRole('button', { name: 'Add another' }).click()
    const editor2 = h.getByRole('dialog', { name: 'Add a question' })
    await editor2.getByRole('switch', { name: 'Discussion question' }).click()
    await editor2.getByLabel('Prompt', { exact: true }).fill('Which language would you learn next, and why?')
    await editor2.getByLabel('Reveal (optional)').fill('Spanish is the most-studied language after English.')
    await editor2.getByRole('button', { name: 'Add question' }).click()
    await expect(h.getByText(/2 items · 1 discussion/i)).toBeVisible()

    // --- Host it (own packs are listed first) ---
    const { pin } = await createGame(h, 'rapid-fire', { pack: /E2E Quiz Pack/, rounds: 'max' })
    const ava = await joinAsPlayer(browser, pin, 'Ava Quiz')
    const ben = await joinAsPlayer(browser, pin, 'Ben Quiz')
    await startGame(h, [ava, ben])

    // Round 1 — the host can privately peek at the answer.
    expect(await peekAnswer(h)).toBe('B — Hola')
    await ava.page.getByRole('button', { name: /Hola/ }).click()
    await expect(ava.page.getByText('Answer locked in! Fingers crossed.')).toBeVisible()
    await ben.page.getByRole('button', { name: /Bonjour/ }).click()

    await expect(h.getByText('Question 1 results')).toBeVisible()
    await expect(h.getByText('1 of 2 got it right (50%)')).toBeVisible()
    expect(await revealMessage(ava.page)).toBe('Nice one!')
    expect(await revealMessage(ben.page)).toBe('Not this time — keep going!')
    await expect(ben.page.getByText('+0', { exact: true })).toBeVisible()

    // Round 2 — discussion: nothing to answer, the host reveals when the talk is done.
    await h.getByRole('button', { name: 'Next question' }).click()
    for (const p of [ava, ben]) await expect(p.page.getByText('Talk it over with the room — no answers needed.')).toBeVisible()
    // The host is told there is nothing to wait for, instead of "0 / 2 answered".
    await expect(h.getByText(/Discussion question: nothing to answer on phones/)).toBeVisible()
    await expect(h.getByText(/\d+ \/ \d+ answered/)).toBeHidden()
    await h.getByRole('button', { name: 'Reveal now' }).click()
    await expect(h.getByText('Question 2 results')).toBeVisible()
    await expect(h.getByText('Spanish is the most-studied language after English.')).toBeVisible()
    await expect(ava.page.getByText('Spanish is the most-studied language after English.')).toBeVisible()

    await finish(h)
    await expect(h.getByRole('heading', { level: 1 })).toContainText('Ava Quiz wins!')
    await expect(h.getByRole('heading', { name: 'Fun awards' })).toBeVisible()
    await expect(h.getByText('Speed Demon')).toBeVisible()
    await expectResultsFor([ava, ben])
    await expect(ava.page.getByText(/You finished 1st with \d+ points/)).toBeVisible()
    await expect(ben.page.getByText(/You finished 2nd with 0 points/)).toBeVisible()
    await closeAll(hc, ava.context, ben.context)
  })

  test('Two Truths and a Lie: players write statements, then vote on each other', async ({ browser }) => {
    const seen = await playTwoTruths(browser, host)
    // The message follows the result, not the taking-part points everyone gets.
    expect(seen.spottedAuthor).toBe('They saw right through you!')
    expect(seen.fooledVoter).toBe('Not this time — keep going!')
  })

  for (const mode of [
    { id: 'who-am-i', name: 'Who Am I (clues)', heading: /Who am I\?/ },
    { id: 'guess-the-emoji', name: 'Guess the Emoji (guess)', heading: null },
  ]) {
    test(`${mode.name}: right guess, three wrong guesses, early reveal`, async ({ browser }) => {
      const { context: hc, page: h } = await openAsHost(browser, host)
      const { pin } = await createGame(h, mode.id, { rounds: 'min' })
      const ava = await joinAsPlayer(browser, pin, `Ava ${mode.id.slice(0, 5)}`)
      const ben = await joinAsPlayer(browser, pin, `Ben ${mode.id.slice(0, 5)}`)
      await startGame(h, [ava, ben])

      const answer = await peekAnswer(h)
      expect(answer.length).toBeGreaterThan(0)
      if (mode.heading) await expect(ava.page.getByText(mode.heading).first()).toBeVisible()
      await expect(ava.page.getByText('3 guesses left')).toBeVisible()

      await guess(ava.page, answer)
      await expect(ava.page.getByText(`“${answer}” is right!`)).toBeVisible()

      await guess(ben.page, 'definitely wrong one')
      await expect(ben.page.getByText(/2 guesses left/)).toBeVisible()
      await guess(ben.page, 'definitely wrong two')
      await expect(ben.page.getByText(/1 guess left/)).toBeVisible()
      await guess(ben.page, 'definitely wrong three')
      await expect(ben.page.getByText('Out of guesses!')).toBeVisible()

      // Everyone is either right or out of guesses → early reveal.
      await expect(h.getByText('Question 1 results')).toBeVisible()
      await expect(h.getByText('1 of 2 cracked it')).toBeVisible()
      expect(await revealMessage(ava.page)).toBe('Nice one!')
      expect(await revealMessage(ben.page)).toBe('Not this time — keep going!')
      await expect(ben.page.getByText('The answer').first()).toBeVisible()
      await expect(ben.page.getByText(answer, { exact: true })).toBeVisible()

      await finish(h)
      await expect(h.getByRole('heading', { level: 1 })).toContainText(`${ava.nickname} wins!`)
      await expectResultsFor([ava, ben])
      await closeAll(hc, ava.context, ben.context)
    })
  }
})
