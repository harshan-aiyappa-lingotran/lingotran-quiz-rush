import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import type { GameMode } from '@/data/types'
import { ENGINE_LABEL, modeVisual } from '@/game/modes'
import { cn } from '@/lib/utils'

/**
 * Game-mode bento card used on the landing page and in the catalogue.
 * `featured` renders the solid Lingotran-purple variant for the large bento tile.
 */
export function GameCard({
  mode,
  to,
  index = 0,
  featured = false,
  className,
}: {
  mode: GameMode
  to?: string
  index?: number
  featured?: boolean
  className?: string
}) {
  const v = modeVisual(mode.id)
  const Icon = v.icon
  const body = (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      whileHover={{ y: -6 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: (index % 3) * 0.06 }}
      className={cn(
        'group relative flex h-full flex-col gap-4 overflow-hidden rounded-3xl p-6 transition-colors',
        featured
          ? 'bg-lingotran-700 text-white md:p-8'
          : 'bento-card text-card-foreground hover:border-primary/50',
        // the grid item carries the bento span: the Link when linked, otherwise the card itself
        !to && className,
      )}
    >
      <div className="flex items-start justify-between">
        <span
          className={cn(
            'grid size-14 place-items-center rounded-2xl transition-transform duration-300 group-hover:scale-105',
            featured ? 'bg-white/15 text-white' : 'bg-primary/10 text-electric dark:bg-primary/20',
          )}
        >
          <Icon className="size-7" />
        </span>
        <Icon
          className={cn(
            'size-10 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6',
            featured ? 'text-white/20' : 'text-overlay/10',
          )}
          aria-hidden
        />
      </div>
      <div className="flex-1">
        <h3 className={cn('font-extrabold', featured ? 'text-2xl md:text-3xl' : 'text-xl')}>{mode.name}</h3>
        <p className={cn('mt-1 text-sm font-medium', featured ? 'text-white/90 md:text-base' : 'text-foreground/80')}>{mode.tagline}</p>
        <p className={cn('mt-3 text-sm', featured ? 'max-w-md text-white/85 md:text-base' : 'text-muted-foreground')}>{mode.description}</p>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className={cn('rounded-full px-2.5 py-1 font-semibold', featured ? 'bg-white/15' : 'bg-overlay/10')}>
          {ENGINE_LABEL[mode.engine]}
        </span>
        {to && (
          <span
            className={cn(
              'flex items-center gap-1 font-bold transition-transform group-hover:translate-x-1',
              featured ? 'text-white' : 'text-electric',
            )}
          >
            Play <ArrowRight className="size-4" />
          </span>
        )}
      </div>
    </motion.div>
  )
  return to ? (
    <Link
      to={to}
      className={cn('block h-full rounded-3xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring', className)}
      aria-label={`${mode.name} — ${mode.tagline}`}
    >
      {body}
    </Link>
  ) : (
    body
  )
}
