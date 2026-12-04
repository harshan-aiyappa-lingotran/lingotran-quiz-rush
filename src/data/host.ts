import { rpc } from './rpc'
import type { GameState, HostDashboard, PollState, SessionSettings } from './types'

// Host-only RPCs. Each one is authorised in the database (auth.uid() must be
// the session's host); the client never decides who is allowed to do what.

export function createSession(input: {
  modeId: string
  packId: string
  title?: string
  settings: Partial<SessionSettings>
}): Promise<{ session_id: string; pin: string }> {
  return rpc('create_session', {
    p_mode_id: input.modeId,
    p_pack_id: input.packId,
    p_title: input.title ?? null,
    p_settings: input.settings,
  })
}

export const getHostState = (sessionId: string) => rpc<GameState>('get_host_state', { p_session_id: sessionId })
/** Cheap read polled about every second; see PollState. */
export const pollHostState = (sessionId: string) => rpc<PollState>('poll_host_state', { p_session_id: sessionId })
export const openLobby = (sessionId: string) => rpc('open_lobby', { p_session_id: sessionId })
export const startSession = (sessionId: string) => rpc('start_session', { p_session_id: sessionId })
export const closeSubmissions = (sessionId: string) => rpc('close_submissions', { p_session_id: sessionId })
export const revealRound = (sessionId: string) => rpc('reveal_current_round', { p_session_id: sessionId })
export const nextRound = (sessionId: string, expectedRoundId: string | null) =>
  rpc<{ ok: boolean; completed?: boolean; stale?: boolean }>('next_round', {
    p_session_id: sessionId,
    p_expected_round_id: expectedRoundId,
  })
export const pauseSession = (sessionId: string) => rpc('pause_session', { p_session_id: sessionId })
export const resumeSession = (sessionId: string) => rpc('resume_session', { p_session_id: sessionId })
export const endSession = (sessionId: string) => rpc('end_session', { p_session_id: sessionId })
export const removePlayer = (sessionId: string, playerId: string) =>
  rpc('remove_player', { p_session_id: sessionId, p_player_id: playerId })
export const awardBonus = (sessionId: string, playerId: string, points: number, note?: string) =>
  rpc('award_bonus', { p_session_id: sessionId, p_player_id: playerId, p_points: points, p_note: note ?? null })
export const getHostDashboard = (limit = 50) => rpc<HostDashboard>('get_host_dashboard', { p_limit: limit })
