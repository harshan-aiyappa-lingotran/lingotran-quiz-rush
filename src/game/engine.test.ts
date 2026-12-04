import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LeaderboardEntry, RoundState, SessionInfo } from '@/data/types'
import {
  deriveStage,
  formatPin,
  hasAnswered,
  isLeaderboardVisibleToPlayers,
  joinUrl,
  msUntil,
  ordinal,
  percent,
  podiumOrder,
  revealOutcome,
  roundProgress,
  sessionStatusLabel,
} from './engine'

const T0 = Date.parse('2026-12-04T10:00:00.000Z')
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString()

function session(overrides: Partial<SessionInfo> = {}): SessionInfo {
  return {
    id: 's1',
    title: 'Test game',
    pin: 'ABC234',
    status: 'in_progress',
    phase: 'rounds',
    mode: { id: 'rapid-fire', name: 'Rapid Fire', engine: 'quiz' },
    settings: {
      rounds: 10,
      duration_seconds: 20,
      read_seconds: 3,
      discussion_seconds: 60,
      submission_seconds: 180,
      leaderboard: 'after_reveal',
      teams: 0,
      speed_bonus: true,
      max_players: 150,
      allow_late_join: true,
      auto_reveal: true,
      live_results: true,
      shuffle: false,
      use_player_submissions: true,
      max_attempts: 3,
      scoring: {
        correct: 100,
        lie_guess: 100,
        participation: 20,
        challenge_winner: 50,
        speed_bonus_max: 50,
        clue_bonus: 25,
        creativity_max: 50,
      },
    },
    round_count: 10,
    rounds_done: 0,
    submissions_deadline: null,
    submission_count: null,
    paused_at: null,
    started_at: iso(-60_000),
    ended_at: null,
    end_reason: null,
    expires_at: iso(86_400_000),
    player_count: 3,
    ...overrides,
  }
}

function round(overrides: Partial<RoundState> = {}): RoundState {
  return {
    id: 'r1',
    index: 1,
    kind: 'question',
    status: 'voting',
    duration_seconds: 20,
    opens_at: iso(0),
    ends_at: iso(20_000),
    revealed_at: null,
    content: {},
    answered_count: 0,
    eligible_count: 3,
    max_attempts: 3,
    is_mine: false,
    ...overrides,
  }
}

const entry = (rank: number, nickname: string, score: number): LeaderboardEntry => ({
  player_id: nickname,
  nickname,
  avatar: 'fox',
  team: null,
  score,
  rank,
})

describe('deriveStage', () => {
  it('maps session lifecycle states', () => {
    expect(deriveStage({ session: session({ status: 'completed' }), round: round() }, T0)).toBe('completed')
    expect(deriveStage({ session: session({ status: 'paused' }), round: round() }, T0)).toBe('paused')
    expect(deriveStage({ session: session({ status: 'created' }), round: null }, T0)).toBe('lobby')
    expect(deriveStage({ session: session({ status: 'waiting' }), round: null }, T0)).toBe('lobby')
  })

  it('shows the Two Truths submission phase', () => {
    expect(deriveStage({ session: session({ phase: 'submissions' }), round: null }, T0)).toBe('submissions')
  })

  it('is "get_ready" before opens_at and "answering" after', () => {
    const r = round({ status: 'active', opens_at: iso(3_000), ends_at: iso(23_000) })
    expect(deriveStage({ session: session(), round: r }, T0)).toBe('get_ready')
    expect(deriveStage({ session: session(), round: r }, T0 + 3_000)).toBe('answering')
  })

  it('treats revealed / completed rounds as revealed and pending as between rounds', () => {
    expect(deriveStage({ session: session(), round: round({ status: 'revealed' }) }, T0)).toBe('revealed')
    expect(deriveStage({ session: session(), round: round({ status: 'completed' }) }, T0)).toBe('revealed')
    expect(deriveStage({ session: session(), round: round({ status: 'pending' }) }, T0)).toBe('between_rounds')
    expect(deriveStage({ session: session(), round: null }, T0)).toBe('between_rounds')
  })
})

describe('msUntil / roundProgress', () => {
  it('counts down to a deadline and never goes negative', () => {
    expect(msUntil(iso(5_000), T0)).toBe(5_000)
    expect(msUntil(iso(-5_000), T0)).toBe(0)
    expect(msUntil(null, T0)).toBe(0)
  })

  it('freezes at the pause moment while paused', () => {
    const pausedAt = iso(2_000)
    expect(msUntil(iso(10_000), T0 + 60_000, pausedAt)).toBe(8_000)
  })

  it('reports progress through the answering window', () => {
    const r = round({ opens_at: iso(0), ends_at: iso(20_000) })
    expect(roundProgress(r, T0)).toBe(0)
    expect(roundProgress(r, T0 + 10_000)).toBeCloseTo(0.5)
    expect(roundProgress(r, T0 + 30_000)).toBe(1)
    expect(roundProgress(round({ opens_at: null }), T0)).toBe(0)
  })
})

describe('hasAnswered', () => {
  it('detects votes and quiz answers', () => {
    expect(hasAnswered(null)).toBe(false)
    expect(hasAnswered(round({ mine: null }))).toBe(false)
    expect(hasAnswered(round({ mine: { choice: 'a' } }))).toBe(true)
    expect(hasAnswered(round({ mine: { answer: { choice: 0 } } }))).toBe(true)
  })

  it('for guessing games, is done only when correct or out of attempts', () => {
    expect(hasAnswered(round({ mine: { answer: { guess: 'x' }, attempts: 1, is_correct: false } }))).toBe(false)
    expect(hasAnswered(round({ mine: { answer: { guess: 'x' }, attempts: 1, is_correct: true } }))).toBe(true)
    expect(hasAnswered(round({ max_attempts: 3, mine: { answer: { guess: 'x' }, attempts: 3, is_correct: false } }))).toBe(true)
  })
})

describe('revealOutcome', () => {
  const lie = (fooled: number, total: number) =>
    ({ type: 'lie', counts: { '0': 0, '1': 0, '2': 0 }, total, lie_index: 2, fooled, correct_count: total - fooled, author: null }) as const
  const revealed = (overrides: Partial<RoundState>) => round({ status: 'revealed', ...overrides })

  it('Two Truths voter: spotting the lie is right; being fooled is wrong despite taking-part points', () => {
    expect(revealOutcome(revealed({ mine: { choice: '2' }, results: lie(0, 1), my_points: 100 }))).toBe('right')
    expect(revealOutcome(revealed({ mine: { choice: '0' }, results: lie(1, 1), my_points: 20 }))).toBe('wrong')
    expect(revealOutcome(revealed({ mine: null, results: lie(1, 1) }))).toBe('missed')
  })

  it('Two Truths author: fooled at least half, spotted, or no votes', () => {
    expect(revealOutcome(revealed({ is_mine: true, results: lie(1, 2), my_points: 70 }))).toBe('author_fooled')
    expect(revealOutcome(revealed({ is_mine: true, results: lie(0, 1), my_points: 20 }))).toBe('author_spotted')
    expect(revealOutcome(revealed({ is_mine: true, results: lie(1, 3), my_points: 20 }))).toBe('author_spotted')
    expect(revealOutcome(revealed({ is_mine: true, results: lie(0, 0), my_points: 20 }))).toBe('author_no_votes')
  })

  it('polls have no right answer; quiz and guessing games follow is_correct, not points', () => {
    const poll = { type: 'poll', counts: { a: 1, b: 0 }, total: 1, percent: { a: 100, b: 0 }, majority: 'a' } as const
    expect(revealOutcome(revealed({ mine: { choice: 'a' }, results: poll, my_points: 20 }))).toBe('voted')
    expect(revealOutcome(revealed({ mine: null, results: poll }))).toBe('missed')
    const quiz = { type: 'quiz', counts: {}, total: 1, correct: 1, correct_count: 0 } as const
    expect(revealOutcome(revealed({ mine: { answer: { choice: 0 }, is_correct: false }, results: quiz, my_points: 30 }))).toBe('wrong')
    expect(revealOutcome(revealed({ mine: { answer: { choice: 1 }, is_correct: true }, results: quiz, my_points: 130 }))).toBe('right')
  })
})

describe('formatting helpers', () => {
  it('percent rounds and handles zero totals', () => {
    expect(percent(2, 3)).toBe(67)
    expect(percent(1, 3)).toBe(33)
    expect(percent(5, 0)).toBe(0)
  })

  it('ordinal handles teens and tens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th',
    ])
  })

  it('formatPin splits a 6-character PIN into two groups', () => {
    expect(formatPin('ABC234')).toBe('ABC 234')
    expect(formatPin('ABC')).toBe('ABC')
  })

  it('podiumOrder returns 2nd, 1st, 3rd', () => {
    const order = podiumOrder([entry(1, 'Ann', 300), entry(2, 'Bo', 200), entry(3, 'Cy', 100), entry(4, 'Di', 50)])
    expect(order.map((e) => e?.nickname)).toEqual(['Bo', 'Ann', 'Cy'])
    expect(podiumOrder([entry(1, 'Solo', 10)]).map((e) => e?.nickname)).toEqual([undefined, 'Solo', undefined])
  })

  it('sessionStatusLabel distinguishes end reasons and the submission phase', () => {
    expect(sessionStatusLabel({ status: 'in_progress', phase: 'submissions', end_reason: null })).toBe('Collecting statements')
    expect(sessionStatusLabel({ status: 'in_progress', phase: 'rounds', end_reason: null })).toBe('Live')
    expect(sessionStatusLabel({ status: 'completed', phase: 'final', end_reason: 'expired' })).toBe('Expired')
    expect(sessionStatusLabel({ status: 'completed', phase: 'final', end_reason: 'cancelled' })).toBe('Cancelled')
    expect(sessionStatusLabel({ status: 'completed', phase: 'final', end_reason: 'finished' })).toBe('Completed')
  })
})

describe('isLeaderboardVisibleToPlayers', () => {
  it('follows the host setting', () => {
    const revealed = round({ status: 'revealed' })
    const open = round({ status: 'voting' })
    const s = (leaderboard: SessionInfo['settings']['leaderboard'], status: SessionInfo['status'] = 'in_progress') =>
      session({ status, settings: { ...session().settings, leaderboard } })

    expect(isLeaderboardVisibleToPlayers(s('always'), open)).toBe(true)
    expect(isLeaderboardVisibleToPlayers(s('after_reveal'), open)).toBe(false)
    expect(isLeaderboardVisibleToPlayers(s('after_reveal'), revealed)).toBe(true)
    expect(isLeaderboardVisibleToPlayers(s('after_reveal'), null)).toBe(false)
    expect(isLeaderboardVisibleToPlayers(s('end'), revealed)).toBe(false)
    expect(isLeaderboardVisibleToPlayers(s('end', 'completed'), revealed)).toBe(true)
  })
})

describe('joinUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('uses the configured public site URL', () => {
    vi.stubEnv('VITE_PUBLIC_SITE_URL', 'https://quizrush.example/')
    expect(joinUrl('ABC234')).toBe('https://quizrush.example/join?pin=ABC234')
  })
})
