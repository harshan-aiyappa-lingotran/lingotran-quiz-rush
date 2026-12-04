import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayerCredentials } from './types'
import { clearCredentials, loadCredentials, loadLastProfile, saveCredentials } from './playerStorage'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
  }
}

const creds: PlayerCredentials = {
  sessionId: 'session-1',
  playerId: 'player-1',
  token: 'a'.repeat(48),
  nickname: 'Asha',
  avatar: 'owl',
}

describe('player credential storage (reconnect support)', () => {
  let storage: Storage
  beforeEach(() => {
    storage = memoryStorage()
    vi.stubGlobal('window', { localStorage: storage })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('round-trips credentials per session', () => {
    saveCredentials(creds)
    expect(loadCredentials('session-1')).toEqual(creds)
    expect(loadCredentials('session-2')).toBeNull()
  })

  it('remembers the last nickname/avatar for the next join', () => {
    saveCredentials(creds)
    expect(loadLastProfile()).toEqual({ nickname: 'Asha', avatar: 'owl' })
  })

  it('clears credentials when leaving', () => {
    saveCredentials(creds)
    clearCredentials('session-1')
    expect(loadCredentials('session-1')).toBeNull()
  })

  it('ignores corrupt or mismatched entries', () => {
    storage.setItem('quizrush:player:session-1', '{not json')
    expect(loadCredentials('session-1')).toBeNull()
    storage.setItem('quizrush:player:session-1', JSON.stringify({ ...creds, sessionId: 'other' }))
    expect(loadCredentials('session-1')).toBeNull()
  })

  it('is a no-op when storage is unavailable', () => {
    vi.unstubAllGlobals()
    expect(() => saveCredentials(creds)).not.toThrow()
    expect(loadCredentials('session-1')).toBeNull()
  })
})
