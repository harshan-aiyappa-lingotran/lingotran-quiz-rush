import { motion } from 'framer-motion'
import { Crown } from 'lucide-react'
import { percent } from '@/game/engine'
import { ANSWER_SHAPES } from '@/game/modes'
import { cn } from '@/lib/utils'

interface Side {
  key: 'a' | 'b'
  label: string
  emoji?: string
}

/** Two solid brand tiles: equal weight, told apart by letter + shape (not hue). */
const SIDE_STYLE = {
  a: 'bg-lingotran-600 dark:bg-lingotran-500',
  b: 'bg-lingotran-800 dark:bg-lingotran-700',
} as const

/**
 * Two big A/B choices (Would You Rather / This or That). When `counts` is
 * provided, each side fills with a live, spring-animated vote bar.
 */
export function VotingPanel({
  a,
  b,
  selected,
  counts,
  majority,
  onVote,
  disabled,
  size = 'lg',
}: {
  a: Omit<Side, 'key'>
  b: Omit<Side, 'key'>
  selected?: string | null
  counts?: { a: number; b: number }
  majority?: 'a' | 'b' | 'tie'
  onVote?: (choice: 'a' | 'b') => void
  disabled?: boolean
  size?: 'md' | 'lg'
}) {
  const total = counts ? counts.a + counts.b : 0
  const sides: Side[] = [
    { key: 'a', ...a },
    { key: 'b', ...b },
  ]
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-5">
      {sides.map((side, i) => {
        const pct = counts ? percent(counts[side.key], total) : null
        const isSelected = selected === side.key
        const isMajority = majority && majority !== 'tie' && majority === side.key
        const Shape = ANSWER_SHAPES[i]!.icon
        return (
          <motion.button
            key={side.key}
            type="button"
            disabled={disabled || !onVote}
            onClick={() => onVote?.(side.key)}
            initial={{ opacity: 0, x: i === 0 ? -40 : 40 }}
            animate={{
              opacity: selected && !isSelected ? 0.6 : 1,
              x: 0,
              // Lock-in: a quick pop that settles slightly raised.
              scale: isSelected ? [null, 1.05, 1.02] : 1,
            }}
            whileHover={!disabled && onVote ? { scale: 1.02, y: -4 } : undefined}
            whileTap={!disabled && onVote ? { scale: 0.97 } : undefined}
            transition={{ type: 'spring', stiffness: 300, damping: 22, scale: { duration: 0.24 } }}
            aria-pressed={isSelected}
            className={cn(
              'relative isolate flex flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl p-6 text-center text-white shadow-md disabled:cursor-default outline-none focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              size === 'lg' ? 'min-h-44 md:min-h-64' : 'min-h-32',
              SIDE_STYLE[side.key],
              isSelected && 'ring-4 ring-foreground ring-offset-2 ring-offset-background',
            )}
          >
            {pct !== null && (
              <motion.span
                className="absolute inset-x-0 bottom-0 -z-10 bg-navy-950/30"
                initial={{ height: 0 }}
                animate={{ height: `${pct}%` }}
                transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
                aria-hidden
              />
            )}
            <span className="absolute top-3 left-4 flex items-center gap-1 text-sm font-black">
              <Shape className="size-3.5 fill-current" strokeWidth={2.5} aria-hidden />
              {side.key.toUpperCase()}
            </span>
            {isMajority && (
              <motion.span
                initial={{ scale: 0, rotate: -40 }}
                animate={{ scale: 1, rotate: 0 }}
                className="absolute top-3 right-4 flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold"
              >
                <Crown className="size-3.5" /> Majority
              </motion.span>
            )}
            {side.emoji && <span className={cn(size === 'lg' ? 'text-5xl md:text-6xl' : 'text-4xl')}>{side.emoji}</span>}
            <span className={cn('font-extrabold leading-tight', size === 'lg' ? 'text-xl md:text-3xl' : 'text-lg')}>
              {side.label}
            </span>
            {pct !== null && (
              <motion.span
                key={pct}
                initial={{ scale: 1.3, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-3xl font-black tabular-nums md:text-4xl"
              >
                {pct}%
                <span className="ml-2 text-sm font-semibold">
                  {counts![side.key]} vote{counts![side.key] === 1 ? '' : 's'}
                </span>
              </motion.span>
            )}
            {isSelected && <span className="text-xs font-bold tracking-widest uppercase">Your pick</span>}
          </motion.button>
        )
      })}
    </div>
  )
}
