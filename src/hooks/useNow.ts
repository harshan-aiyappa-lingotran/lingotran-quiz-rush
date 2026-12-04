import { useEffect, useState } from 'react'
import { onClockChange, serverNow } from '@/data/clock'

/** Server-synchronised "now" that re-renders every `intervalMs`. */
export function useServerNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => serverNow())
  useEffect(() => {
    const tick = () => setNow(serverNow())
    const id = window.setInterval(tick, intervalMs)
    const off = onClockChange(tick)
    return () => {
      window.clearInterval(id)
      off()
    }
  }, [intervalMs])
  return now
}
