import type { PlayerCredentials } from './types'

// A player's seat (credentials) is saved per game in two places:
// - sessionStorage, which belongs to one browser tab and survives a refresh, so
//   two players in two tabs of the same browser each keep their own seat;
// - localStorage, shared by the browser, so a closed tab or a new tab can
//   resume the most recent seat.
// Reads try this tab's seat first.

const KEY = (sessionId: string) => `quizrush:player:${sessionId}`
const PROFILE_KEY = 'quizrush:last-profile'

function storage(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : (window[kind] ?? null)
  } catch {
    return null // storage blocked (private mode, strict cookie settings)
  }
}

function trySet(s: Storage | null, key: string, value: string): void {
  try {
    s?.setItem(key, value)
  } catch {
    /* quota exceeded or blocked: the seat just won't survive a refresh */
  }
}

function parse(raw: string | null | undefined, sessionId: string): PlayerCredentials | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as PlayerCredentials
    if (parsed.sessionId === sessionId && parsed.playerId && typeof parsed.token === 'string') return parsed
  } catch {
    /* ignore corrupt entries */
  }
  return null
}

export function saveCredentials(c: PlayerCredentials): void {
  const value = JSON.stringify(c)
  trySet(storage('sessionStorage'), KEY(c.sessionId), value)
  const local = storage('localStorage')
  trySet(local, KEY(c.sessionId), value)
  trySet(local, PROFILE_KEY, JSON.stringify({ nickname: c.nickname, avatar: c.avatar }))
}

export function loadCredentials(sessionId: string): PlayerCredentials | null {
  const tab = storage('sessionStorage')
  const own = parse(tab?.getItem(KEY(sessionId)), sessionId)
  if (own) return own
  const shared = parse(storage('localStorage')?.getItem(KEY(sessionId)), sessionId)
  // Adopt the browser's latest seat for this tab, so a later join in another tab can't swap it.
  if (shared) trySet(tab, KEY(sessionId), JSON.stringify(shared))
  return shared
}

export function clearCredentials(sessionId: string): void {
  for (const s of [storage('sessionStorage'), storage('localStorage')]) {
    try {
      s?.removeItem(KEY(sessionId))
    } catch {
      /* blocked storage */
    }
  }
}

export function loadLastProfile(): { nickname: string; avatar: string } | null {
  const raw = storage('localStorage')?.getItem(PROFILE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as { nickname: string; avatar: string }
  } catch {
    return null
  }
}
