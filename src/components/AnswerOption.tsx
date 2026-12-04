import { motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { ANSWER_COLORS } from '@/game/modes'
import { cn } from '@/lib/utils'

export type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed'

/** A large, tappable answer tile (A–D). */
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
  const color = ANSWER_COLORS[index % ANSWER_COLORS.length]!
  const pct = total && count !== undefined ? Math.round((count / Math.max(total, 1)) * 100) : null
  return (
    <motion.button
      type="button"
      disabled={disabled || !onSelect}
      onClick={onSelect}
      initial={{ opacity: 0, y: 24, scale: 0.95 }}
      animate={{
        opacity: state === 'dimmed' || state === 'wrong' ? 0.45 : 1,
        y: 0,
        scale: state === 'selected' || state === 'correct' ? 1.02 : 1,
      }}
      whileHover={!disabled && onSelect ? { y: -3 } : undefined}
      whileTap={!disabled && onSelect ? { scale: 0.96 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 25, delay: index * 0.05 }}
      aria-pressed={state === 'selected'}
      className={cn(
        'relative flex w-full items-center gap-3 overflow-hidden rounded-2xl text-left font-bold text-navy-950 shadow-lg transition-shadow disabled:cursor-default',
        compact ? 'min-h-14 px-4 py-3 text-base' : 'min-h-20 px-5 py-4 text-lg md:text-xl',
        color.bg,
        state === 'selected' && 'ring-4 ring-foreground',
        state === 'correct' && 'ring-4 ring-success',
      )}
    >
      {pct !== null && (
        <motion.span
          className="absolute inset-y-0 left-0 bg-white/30"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 80, damping: 18 }}
          aria-hidden
        />
      )}
      <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-navy-950/15 text-base font-black">
        {color.label}
      </span>
      <span className="relative flex-1">{label}</span>
      {pct !== null && (
        <span className="relative text-sm font-black tabular-nums">
          {count} · {pct}%
        </span>
      )}
      {state === 'correct' && <Check className="relative size-7 shrink-0" strokeWidth={3} aria-label="Correct answer" />}
      {state === 'wrong' && <X className="relative size-6 shrink-0" strokeWidth={3} aria-label="Wrong answer" />}
    </motion.button>
  )
}
