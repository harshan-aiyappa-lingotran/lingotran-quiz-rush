import { motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { ANSWER_SHAPES } from '@/game/modes'
import { cn } from '@/lib/utils'

export type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed'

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
    <motion.button
      type="button"
      disabled={disabled || !onSelect}
      onClick={onSelect}
      initial={{ opacity: 0, y: 24, scale: 0.95 }}
      animate={{
        opacity: state === 'dimmed' || state === 'wrong' ? 0.5 : 1,
        y: 0,
        scale: state === 'selected' || state === 'correct' ? 1.02 : 1,
      }}
      whileHover={interactive ? { y: -3 } : undefined}
      whileTap={interactive ? { scale: 0.96 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 25, delay: index * 0.05 }}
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
          transition={{ type: 'spring', stiffness: 80, damping: 18 }}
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
      {state === 'correct' && <Check className="relative size-7 shrink-0 text-success" strokeWidth={3} aria-label="Correct answer" />}
      {state === 'wrong' && <X className="relative size-6 shrink-0 text-destructive" strokeWidth={3} aria-label="Wrong answer" />}
    </motion.button>
  )
}
