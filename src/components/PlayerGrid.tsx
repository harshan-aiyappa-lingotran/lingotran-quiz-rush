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
    // As many columns as fit with at least 10rem each, so a nickname is readable on any screen
    // (fixed column counts squeezed names to one letter in the lobby's side column).
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3', className)} aria-label="Players">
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
                // A corner badge, so it never takes room from the name. Touch screens can't hover, so
                // it is always shown there; with a mouse it stays out of the way (the lobby is on the
                // big screen) until hover or focus.
                className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition hover:border-destructive hover:bg-destructive hover:text-white [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
                aria-label={`Remove ${p.nickname}`}
              >
                <UserMinus className="size-3.5" />
              </button>
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}
