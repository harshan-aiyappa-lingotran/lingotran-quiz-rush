import { motion } from 'framer-motion'
import type { GameMode } from '@/data/types'
import { modeVisual } from '@/game/modes'
import { cn } from '@/lib/utils'

/** Compact, keyboard-accessible mode picker (radio group). */
export function GameModeSelector({
  modes,
  value,
  onChange,
  className,
}: {
  modes: GameMode[]
  value: string | null
  onChange: (modeId: string) => void
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label="Game mode" className={cn('flex gap-2 overflow-x-auto pb-1', className)}>
      {modes.map((m) => {
        const v = modeVisual(m.id)
        const Icon = v.icon
        const active = value === m.id
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(m.id)}
            className={cn(
              'relative flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
              active ? 'text-white' : 'bg-overlay/5 text-muted-foreground hover:bg-overlay/10 hover:text-foreground',
            )}
          >
            {active && (
              <motion.span
                layoutId="mode-pill"
                className={cn('absolute inset-0 rounded-full bg-linear-to-r', v.gradient)}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <Icon className="relative size-4" />
            <span className="relative">{m.name}</span>
          </button>
        )
      })}
    </div>
  )
}
