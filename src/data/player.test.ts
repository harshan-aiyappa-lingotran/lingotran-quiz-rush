import { describe, expect, it, vi } from 'vitest'

// The data layer must never need a real database for pure helpers.
vi.mock('@/data/supabase', () => ({ supabase: {}, isSupabaseConfigured: false }))

const { lookupPin, normalizePin } = await import('./player')

describe('normalizePin', () => {
  it('upper-cases and strips separators', () => {
    expect(normalizePin('abc 234')).toBe('ABC234')
    expect(normalizePin('ab-c2-34')).toBe('ABC234')
  })

  it('caps the PIN at 6 characters', () => {
    expect(normalizePin('abc234xyz')).toBe('ABC234')
    expect(normalizePin('')).toBe('')
  })
})

describe('RPC wrapper without configuration', () => {
  it('fails with a clear not_configured error instead of calling the network', async () => {
    await expect(lookupPin('ABC234')).rejects.toMatchObject({ code: 'not_configured' })
  })
})
