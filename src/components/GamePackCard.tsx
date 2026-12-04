import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Check, Layers, Sparkles } from 'lucide-react'
import type { GamePack } from '@/data/types'
import { cn } from '@/lib/utils'

export function GamePackCard({
  pack,
  selected,
  onSelect,
  actions,
  index = 0,
}: {
  pack: GamePack
  selected?: boolean
  onSelect?: () => void
  actions?: ReactNode
  index?: number
}) {
  const builtIn = pack.owner_id === null
  const Comp = onSelect ? motion.button : motion.div
  return (
    <Comp
      type={onSelect ? 'button' : undefined}
      onClick={onSelect}
      aria-pressed={onSelect ? selected : undefined}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 24, delay: index * 0.04 }}
      className={cn(
        'glass relative flex h-full w-full flex-col gap-3 rounded-2xl p-4 text-left transition-colors',
        onSelect && 'cursor-pointer hover:bg-overlay/[0.07]',
        selected && 'bg-primary/10 ring-2 ring-primary',
      )}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-overlay/10 text-2xl" aria-hidden>
          {pack.cover_emoji}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="leading-tight font-bold">{pack.title}</h4>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>{pack.category}</span>
            <span>·</span>
            <span className="capitalize">{pack.difficulty}</span>
          </p>
        </div>
        {selected && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            <Check className="size-4" strokeWidth={3} />
          </motion.span>
        )}
      </div>
      {pack.description && <p className="line-clamp-2 text-sm text-muted-foreground">{pack.description}</p>}
      <div className="mt-auto flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          <Layers className="size-3.5" /> {pack.question_count ?? 0} items
        </span>
        <span
          className={cn(
            'flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
            builtIn ? 'bg-primary/12 text-electric dark:bg-primary/25' : 'bg-overlay/10 text-foreground',
          )}
        >
          {builtIn && <Sparkles className="size-3" />}
          {builtIn ? 'Ready-made' : 'My pack'}
        </span>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </Comp>
  )
}
