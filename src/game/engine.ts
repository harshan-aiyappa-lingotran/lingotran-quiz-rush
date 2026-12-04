import type { GameState, LeaderboardEntry, RoundState, SessionInfo } from '@/data/types'

/**
 * Pure helpers that turn server state into what the UI should show.
 * No React, no I/O — unit tested in src/game/engine.test.ts.
 */

export type Stage =
  | 'lobby'
  | 'submissions'
  | 'get_ready'
  | 'answering'
  | 'revealed'
  | 'between_rounds'
  | 'paused'
  | 'completed'

/** What stage of the game is on screen, derived from session + round + server time. */
export function deriveStage(state: Pick<GameState, 'session' | 'round'>, nowMs: number): Stage {
  const { session, round } = state
  if (session.status === 'completed') return 'completed'
  if (session.status === 'paused') return 'paused'
  if (session.status === 'created' || session.status === 'waiting') return 'lobby'
  if (session.phase === 'submissions') return 'submissions'
  if (!round) return 'between_rounds'
  if (round.status === 'revealed' || round.status === 'completed') return 'revealed'
  if (round.status === 'pending') return 'between_rounds'
  if (round.opens_at && nowMs < Date.parse(round.opens_at)) return 'get_ready'
  return 'answering'
}

/** Milliseconds left until `iso`, frozen at `pausedAt` when the game is paused. */
export function msUntil(iso: string | null | undefined, nowMs: number, pausedAtIso?: string | null): number {
  if (!iso) return 0
  const reference = pausedAtIso ? Date.parse(pausedAtIso) : nowMs
  return Math.max(0, Date.parse(iso) - reference)
}

export function roundProgress(round: RoundState, nowMs: number, pausedAtIso?: string | null): number {
  if (!round.opens_at || !round.ends_at) return 0
  const total = Date.parse(round.ends_at) - Date.parse(round.opens_at)
  if (total <= 0) return 1
  const left = msUntil(round.ends_at, nowMs, pausedAtIso)
  return Math.min(1, Math.max(0, 1 - left / total))
}

export function hasAnswered(round: RoundState | null | undefined): boolean {
  if (!round?.mine) return false
  if (round.mine.choice !== undefined) return true
  if (round.mine.answer?.choice !== undefined) return true
  // Guessing games: "done" when correct or out of attempts.
  return round.mine.is_correct === true || (round.mine.attempts ?? 0) >= round.max_attempts
}

/**
 * What a revealed round means for this player. It is based on the result, not
 * on points: taking-part points (a wrong Two Truths guess, every author) and host
 * bonuses don't make a round a win.
 */
export type RevealOutcome =
  | 'right' // picked the right answer or spotted the lie
  | 'wrong' // answered, but wrong (or fooled)
  | 'voted' // poll: no right answer
  | 'missed' // didn't answer
  | 'author_fooled' // Two Truths author: at least half of the voters were fooled
  | 'author_spotted' // Two Truths author: most voters spotted the lie
  | 'author_no_votes' // Two Truths author: nobody voted

export function revealOutcome(round: RoundState): RevealOutcome {
  const results = round.results
  if (round.is_mine) {
    if (results?.type !== 'lie' || results.total === 0) return 'author_no_votes'
    return results.fooled * 2 >= results.total ? 'author_fooled' : 'author_spotted'
  }
  if (!round.mine) return 'missed'
  if (results?.type === 'poll') return 'voted'
  if (results?.type === 'lie') return Number(round.mine.choice) === results.lie_index ? 'right' : 'wrong'
  return round.mine.is_correct ? 'right' : 'wrong'
}

export function percent(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((100 * part) / total)
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`
}

/** Top three for the podium in display order: 2nd, 1st, 3rd. */
export function podiumOrder(entries: LeaderboardEntry[]): (LeaderboardEntry | undefined)[] {
  const top = entries.slice(0, 3)
  return [top[1], top[0], top[2]]
}

export function isLeaderboardVisibleToPlayers(session: SessionInfo, round: RoundState | null): boolean {
  if (session.status === 'completed') return true
  if (session.settings.leaderboard === 'always') return true
  if (session.settings.leaderboard === 'after_reveal') return round?.status === 'revealed' || round?.status === 'completed'
  return false
}

export function sessionStatusLabel(session: Pick<SessionInfo, 'status' | 'phase' | 'end_reason'>): string {
  switch (session.status) {
    case 'created':
      return 'Created'
    case 'waiting':
      return 'Waiting for players'
    case 'in_progress':
      return session.phase === 'submissions' ? 'Collecting statements' : 'Live'
    case 'paused':
      return 'Paused'
    case 'completed':
      switch (session.end_reason) {
        case 'cancelled':
          return 'Cancelled'
        case 'expired':
          return 'Expired'
        default:
          return 'Completed'
      }
  }
}

export function joinUrl(pin: string): string {
  const base = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.replace(/\/$/, '') ?? window.location.origin
  return `${base}/join?pin=${encodeURIComponent(pin)}`
}

export function formatPin(pin: string): string {
  return pin.length === 6 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin
}
