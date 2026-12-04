/**
 * Server clock synchronisation.
 *
 * Deadlines are set by the database. To render countdowns correctly on
 * devices whose clocks are wrong, we estimate `offset = serverTime - localTime`
 * from every RPC that returns `server_now`, using the request midpoint and
 * preferring low-latency samples (NTP-style).
 */
type Listener = () => void

let offsetMs = 0
let bestRtt = Number.POSITIVE_INFINITY
let samples = 0
const listeners = new Set<Listener>()

export function recordServerTime(serverNowIso: string, sentAt: number, receivedAt: number): void {
  const server = Date.parse(serverNowIso)
  if (Number.isNaN(server)) return
  const rtt = Math.max(0, receivedAt - sentAt)
  // Accept a sample if it's the first, it is as fast as the best seen so far
  // (+ a tolerance), or our best sample is getting stale.
  samples += 1
  if (rtt <= bestRtt + 150 || samples % 10 === 0) {
    bestRtt = Math.min(bestRtt, rtt)
    offsetMs = server - (sentAt + rtt / 2)
    listeners.forEach((l) => l())
  }
}

/** Current time on the server's clock, in ms since epoch. */
export function serverNow(): number {
  return Date.now() + offsetMs
}

export function getClockOffset(): number {
  return offsetMs
}

export function onClockChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Test helper. */
export function __resetClock(): void {
  offsetMs = 0
  bestRtt = Number.POSITIVE_INFINITY
  samples = 0
}
