import { AnimatePresence, motion } from 'framer-motion'
import { Check, UserMinus } from 'lucide-react'
import type { PlayerSummary } from '@/data/types'
import { teamName } from '@/game/avatars'
import { cn } from '@/lib/utils'
import { PlayerAvatar } from './PlayerAvatar'

export function PlayerGrid({
  players,
  online,
  highlightId,
  onRemove,
  showSubmitted = false,
  className,
}: {
  players: PlayerSummary[]
  online?: Set<string>
  highlightId?: string
  onRemove?: (player: PlayerSummary) => void
  showSubmitted?: boolean
  className?: string
}) {
  return (
    <ul className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5', className)} aria-label="Players">
      <AnimatePresence initial={false}>
        {players.map((p) => (
          <motion.li
            key={p.id}
            layout
            initial={{ opacity: 0, scale: 0.6, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={cn(
              'glass group relative flex items-center gap-3 rounded-2xl px-3 py-2.5',
              highlightId === p.id && 'ring-2 ring-electric',
            )}
          >
            <PlayerAvatar avatar={p.avatar} size="sm" online={online ? online.has(p.id) : undefined} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{p.nickname}</p>
              {p.team ? <p className="truncate text-xs text-muted-foreground">{teamName(p.team)}</p> : null}
            </div>
            {showSubmitted && (
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full text-xs',
                  p.submitted ? 'bg-success text-navy-950' : 'bg-overlay/10 text-muted-foreground',
                )}
                aria-label={p.submitted ? 'Submitted' : 'Not submitted yet'}
              >
                {p.submitted ? <Check className="size-3.5" /> : '…'}
              </span>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(p)}
                // Touch screens can't hover, so the button is always shown there. With a mouse it
                // stays out of the way (the lobby is on the big screen) until hover or focus.
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/20 hover:text-destructive [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
                aria-label={`Remove ${p.nickname}`}
              >
                <UserMinus className="size-4" />
              </button>
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}
