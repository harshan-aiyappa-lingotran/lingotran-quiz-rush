import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { GameMode } from '@/data/types'
import { ENGINE_LABEL, modeVisual } from '@/game/modes'
import { cn } from '@/lib/utils'

/** Vibrant game-mode card used on the landing page and in the catalogue. */
export function GameCard({ mode, to, index = 0, className }: { mode: GameMode; to?: string; index?: number; className?: string }) {
  const v = modeVisual(mode.id)
  const Icon = v.icon
  const body = (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      whileHover={{ y: -8, rotate: index % 2 ? 0.6 : -0.6 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: (index % 3) * 0.06 }}
      className={cn('group relative h-full overflow-hidden rounded-3xl p-[1.5px]', className)}
    >
      <div className={cn('absolute inset-0 bg-linear-to-br opacity-70 transition-opacity group-hover:opacity-100', v.gradient)} />
      <div className="relative flex h-full flex-col gap-4 rounded-[calc(1.5rem-1.5px)] bg-navy-900/95 p-6">
        <div className="flex items-start justify-between">
          <motion.span
            className={cn('grid size-14 place-items-center rounded-2xl bg-linear-to-br shadow-lg', v.gradient)}
            whileHover={{ rotate: 12, scale: 1.1 }}
          >
            <Icon className="size-7 text-white" />
          </motion.span>
          <Icon
            className="size-10 text-overlay/15 transition-transform duration-300 group-hover:scale-125 group-hover:rotate-12 group-hover:text-overlay/30"
            aria-hidden
          />
        </div>
        <div className="flex-1">
          <h3 className="text-xl font-extrabold">{mode.name}</h3>
          <p className="mt-1 text-sm font-medium text-foreground/80">{mode.tagline}</p>
          <p className="mt-3 text-sm text-muted-foreground">{mode.description}</p>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="rounded-full bg-overlay/10 px-2.5 py-1 font-semibold">{ENGINE_LABEL[mode.engine]}</span>
          {to && (
            <span className="flex items-center gap-1 font-bold text-electric transition-transform group-hover:translate-x-1">
              Play <ArrowRight className="size-4" />
            </span>
          )}
        </div>
      </div>
    </motion.div>
  )
  return to ? (
    <Link to={to} className="block h-full rounded-3xl focus-visible:ring-2" aria-label={`${mode.name} — ${mode.tagline}`}>
      {body}
    </Link>
  ) : (
    body
  )
}
