import { motion } from 'framer-motion'
import { Pause } from 'lucide-react'
import { useServerNow } from '@/hooks/useNow'
import { msUntil } from '@/game/engine'
import { cn } from '@/lib/utils'

/**
 * Circular countdown to a *server* deadline. The ring and the number are
 * derived from server time — the browser never decides when time is up.
 */
export function CountdownTimer({
  endsAt,
  totalSeconds,
  pausedAt,
  size = 88,
  className,
  label = 'Time left',
}: {
  endsAt: string | null | undefined
  totalSeconds: number
  pausedAt?: string | null
  size?: number
  className?: string
  label?: string
}) {
  const now = useServerNow(100)
  const left = msUntil(endsAt, now, pausedAt)
  const seconds = Math.ceil(left / 1000)
  const fraction = totalSeconds > 0 ? Math.min(1, left / (totalSeconds * 1000)) : 0
  const stroke = 7
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  // Brand purple, amber for the last five seconds, red for the last three, always alongside
  // the number itself (never colour alone).
  const warn = !pausedAt && seconds <= 5 && seconds > 3
  const urgent = !pausedAt && seconds <= 3 && seconds > 0
  const color = urgent ? 'var(--destructive)' : warn ? 'var(--warning)' : 'var(--electric)'

  return (
    <div
      className={cn('relative grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role="timer"
      aria-label={`${label}: ${seconds} seconds`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" className="text-overlay/10" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          style={{ transition: 'stroke-dashoffset 120ms linear, stroke 300ms' }}
        />
      </svg>
      {urgent && (
        // A heartbeat ring each second at the very end (a fade only with reduced motion).
        <motion.span
          key={`beat-${seconds}`}
          className="pointer-events-none absolute inset-0 rounded-full ring-4 ring-destructive"
          initial={{ opacity: 0.7, scale: 1 }}
          animate={{ opacity: 0, scale: 1.25 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          aria-hidden
        />
      )}
      <motion.span
        key={seconds}
        initial={{ scale: urgent ? 1.5 : 1.15, opacity: 0.4 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 20 }}
        className={cn('absolute font-black tabular-nums', size >= 80 ? 'text-3xl' : 'text-xl', urgent && 'text-destructive')}
      >
        {pausedAt ? <Pause className={cn('fill-current', size >= 80 ? 'size-8' : 'size-5')} aria-label="Paused" /> : seconds}
      </motion.span>
    </div>
  )
}

/** Big 3-2-1 overlay used for the "get ready" window before answers open. */
export function GetReadyCountdown({ opensAt, title }: { opensAt: string; title?: string }) {
  const now = useServerNow(100)
  const seconds = Math.ceil(msUntil(opensAt, now) / 1000)
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center" aria-live="polite">
      {title && <p className="text-sm font-semibold tracking-widest text-muted-foreground uppercase">{title}</p>}
      <motion.div
        key={seconds}
        initial={{ scale: 2.2, opacity: 0, rotate: -10 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        exit={{ scale: 0.5, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 14 }}
        className="text-8xl font-black text-electric tabular-nums md:text-9xl"
      >
        {seconds > 0 ? seconds : 'Go!'}
      </motion.div>
      <p className="text-lg font-semibold">Get ready…</p>
    </div>
  )
}
