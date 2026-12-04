import { motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { ANSWER_SHAPES } from '@/game/modes'
import { cn } from '@/lib/utils'

export type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed'

/** How each state looks; the button animates between these with no delay. */
type Frames = number | (number | null)[]
const LOOK: Record<AnswerState, { opacity: number; scale: Frames; x: Frames }> = {
  idle: { opacity: 1, scale: 1, x: 0 },
  // Lock-in: a quick pop that settles slightly raised.
  selected: { opacity: 1, scale: [null, 1.04, 1.02], x: 0 },
  correct: { opacity: 1, scale: 1.02, x: 0 },
  // Your wrong pick gets one small shake (no movement with reduced motion).
  wrong: { opacity: 0.75, scale: 1, x: [null, -7, 7, -4, 4, 0] },
  dimmed: { opacity: 0.5, scale: 1, x: 0 },
}

/**
 * A large, tappable answer tile (A–D). Tiles share one flat surface; the
 * letter + shape badge tells them apart, and right/wrong always shows an icon.
 */
export function AnswerOption({
  index,
  label,
  state = 'idle',
  disabled,
  onSelect,
  count,
  total,
  compact = false,
}: {
  index: number
  label: string
  state?: AnswerState
  disabled?: boolean
  onSelect?: () => void
  count?: number
  total?: number
  compact?: boolean
}) {
  const marker = ANSWER_SHAPES[index % ANSWER_SHAPES.length]!
  const Shape = marker.icon
  const pct = total && count !== undefined ? Math.round((count / Math.max(total, 1)) * 100) : null
  const interactive = !disabled && Boolean(onSelect)
  return (
    // The entrance lives on this wrapper, so its stagger never delays a state change on the button.
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut', delay: index * 0.04 }}
    >
      <motion.button
        type="button"
        disabled={disabled || !onSelect}
        onClick={onSelect}
        animate={LOOK[state]}
        whileHover={interactive ? { y: -3 } : undefined}
        whileTap={interactive ? { scale: 0.96 } : undefined}
        transition={{ duration: 0.16, ease: 'easeOut', scale: { duration: 0.24 }, x: { duration: 0.4, delay: 0.2 } }}
        aria-pressed={state === 'selected'}
        className={cn(
          'relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 bg-card text-left font-bold text-card-foreground shadow-sm transition-colors disabled:cursor-default outline-none focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          compact ? 'min-h-14 px-4 py-3 text-base' : 'min-h-20 px-5 py-4 text-lg md:text-xl',
          state === 'idle' && 'border-border',
          interactive && state === 'idle' && 'hover:border-primary/60',
          state === 'dimmed' && 'border-border',
          state === 'selected' && 'border-primary bg-primary/10',
          state === 'correct' && 'border-success bg-success/10',
          state === 'wrong' && 'border-destructive/70',
        )}
      >
        {pct !== null && (
          <motion.span
            className="absolute inset-y-0 left-0 bg-primary/12 dark:bg-primary/20"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            aria-hidden
          />
        )}
        {state === 'correct' && (
          // One glow on the right answer, settling to a soft inner ring.
          <motion.span
            className="pointer-events-none absolute inset-0 rounded-[inherit] ring-4 ring-success ring-inset"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.35] }}
            transition={{ duration: 0.9, times: [0, 0.3, 1] }}
            aria-hidden
          />
        )}
        <span
          className={cn(
            'relative inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2 text-base font-black',
            state === 'correct' ? 'bg-success text-white dark:text-background' : 'bg-primary text-primary-foreground',
          )}
        >
          <Shape className="size-3.5 fill-current" strokeWidth={2.5} aria-hidden />
          {marker.label}
        </span>
        <span className="relative flex-1">{label}</span>
        {pct !== null && (
          <span className="relative text-sm font-black tabular-nums">
            {count} · {pct}%
          </span>
        )}
        {state === 'selected' && (
          <motion.span
            className="relative grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 26 }}
            aria-hidden
          >
            <Check className="size-4" strokeWidth={3.5} />
          </motion.span>
        )}
        {state === 'correct' && <Check className="relative size-7 shrink-0 text-success" strokeWidth={3} aria-label="Correct answer" />}
        {state === 'wrong' && <X className="relative size-6 shrink-0 text-destructive" strokeWidth={3} aria-label="Wrong answer" />}
      </motion.button>
    </motion.div>
  )
}
