import type { PlayerCredentials } from './types'

// Player credentials are kept per session in localStorage so that a refresh,
// a closed tab or a dropped connection can resume as the same player.

const KEY = (sessionId: string) => `quizrush:player:${sessionId}`
const PROFILE_KEY = 'quizrush:last-profile'

function safeStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function saveCredentials(c: PlayerCredentials): void {
  const s = safeStorage()
  if (!s) return
  s.setItem(KEY(c.sessionId), JSON.stringify(c))
  s.setItem(PROFILE_KEY, JSON.stringify({ nickname: c.nickname, avatar: c.avatar }))
}

export function loadCredentials(sessionId: string): PlayerCredentials | null {
  const raw = safeStorage()?.getItem(KEY(sessionId))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as PlayerCredentials
    if (parsed.sessionId === sessionId && parsed.playerId && typeof parsed.token === 'string') return parsed
  } catch {
    /* ignore corrupt entries */
  }
  return null
}

export function clearCredentials(sessionId: string): void {
  safeStorage()?.removeItem(KEY(sessionId))
}

export function loadLastProfile(): { nickname: string; avatar: string } | null {
  const raw = safeStorage()?.getItem(PROFILE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as { nickname: string; avatar: string }
  } catch {
    return null
  }
}
