import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetClock, getClockOffset, onClockChange, recordServerTime, serverNow } from './clock'

const BASE = 1_800_000_000_000

describe('server clock sync', () => {
  beforeEach(() => {
    __resetClock()
  })

  it('starts with no offset', () => {
    expect(getClockOffset()).toBe(0)
  })

  it('uses the request midpoint (half the round trip)', () => {
    // Sent at BASE, answered at BASE + 200ms; server said BASE + 5000ms.
    recordServerTime(new Date(BASE + 5_000).toISOString(), BASE, BASE + 200)
    expect(getClockOffset()).toBe(5_000 - 100)
  })

  it('prefers fast samples over slow ones', () => {
    recordServerTime(new Date(BASE + 1_000).toISOString(), BASE, BASE + 1_000) // rtt 1000
    recordServerTime(new Date(BASE + 2_050).toISOString(), BASE + 2_000, BASE + 2_100) // rtt 100 → accepted
    const fast = getClockOffset()
    expect(fast).toBe(0)
    recordServerTime(new Date(BASE + 9_000).toISOString(), BASE + 3_000, BASE + 5_000) // rtt 2000 → ignored
    expect(getClockOffset()).toBe(fast)
  })

  it('refreshes from a slow sample every 10th sample so a stale offset cannot stick', () => {
    recordServerTime(new Date(BASE).toISOString(), BASE, BASE + 10) // fast, offset ≈ -5
    for (let i = 0; i < 8; i++) {
      recordServerTime(new Date(BASE + 60_000).toISOString(), BASE, BASE + 3_000) // slow, ignored
    }
    expect(getClockOffset()).toBe(-5)
    recordServerTime(new Date(BASE + 60_000).toISOString(), BASE, BASE + 3_000) // 10th sample
    expect(getClockOffset()).toBe(60_000 - 1_500)
  })

  it('ignores unparsable timestamps', () => {
    recordServerTime('not-a-date', BASE, BASE + 10)
    expect(getClockOffset()).toBe(0)
  })

  it('serverNow applies the offset', () => {
    recordServerTime(new Date(BASE + 10_000).toISOString(), BASE, BASE) // offset 10s
    const before = Date.now()
    const now = serverNow()
    const after = Date.now()
    expect(now).toBeGreaterThanOrEqual(before + 10_000)
    expect(now).toBeLessThanOrEqual(after + 10_000)
  })

  it('notifies listeners until they unsubscribe', () => {
    const listener = vi.fn()
    const off = onClockChange(listener)
    recordServerTime(new Date(BASE).toISOString(), BASE, BASE + 10)
    expect(listener).toHaveBeenCalledTimes(1)
    off()
    recordServerTime(new Date(BASE).toISOString(), BASE, BASE + 10)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
