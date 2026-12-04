import { assertOk, rpc } from './rpc'
import type { GameState, JoinResult, PinLookup, PlayerCredentials, PollState, PublicLeaderboard, SessionResults } from './types'

// Player RPCs. Players have no account: their identity is the player id plus
// a random secret token returned once by join_session and kept on the device.

export function normalizePin(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

export async function lookupPin(pin: string): Promise<NonNullable<PinLookup['session']>> {
  const result = assertOk(await rpc<PinLookup>('lookup_pin', { p_pin: normalizePin(pin) }))
  return result.session!
}

export async function joinSession(pin: string, nickname: string, avatar: string): Promise<PlayerCredentials> {
  const r = assertOk(
    await rpc<JoinResult>('join_session', { p_pin: normalizePin(pin), p_nickname: nickname, p_avatar: avatar }),
  )
  return {
    sessionId: r.session_id!,
    playerId: r.player_id!,
    token: r.token!,
    nickname: r.nickname!,
    avatar: r.avatar!,
  }
}

const creds = (c: PlayerCredentials) => ({ p_session_id: c.sessionId, p_player_id: c.playerId, p_token: c.token })

export const getPlayerState = (c: PlayerCredentials) => rpc<GameState>('get_player_state', creds(c))
/** Cheap read polled every couple of seconds; see PollState. */
export const pollPlayerState = (c: PlayerCredentials) => rpc<PollState>('poll_player_state', creds(c))
export const leaveSession = (c: PlayerCredentials) => rpc('leave_session', creds(c))

export const submitVote = (c: PlayerCredentials, roundId: string, choice: string) =>
  rpc<{ ok: boolean; choice: string }>('submit_vote', { ...creds(c), p_round_id: roundId, p_choice: choice })

export const submitAnswer = (c: PlayerCredentials, roundId: string, answer: { choice: number } | { guess: string }) =>
  rpc<{ ok: boolean; correct?: boolean | null; attempts_left?: number }>('submit_answer', {
    ...creds(c),
    p_round_id: roundId,
    p_answer: answer,
  })

export const submitStatements = (c: PlayerCredentials, statements: string[], lieIndex: number) =>
  rpc<{ ok: boolean }>('submit_statements', { ...creds(c), p_statements: statements, p_lie_index: lieIndex })

export const getLeaderboard = (sessionId: string) => rpc<PublicLeaderboard>('get_leaderboard', { p_session_id: sessionId })
export const getSessionResults = (sessionId: string) =>
  rpc<SessionResults>('get_session_results', { p_session_id: sessionId })
