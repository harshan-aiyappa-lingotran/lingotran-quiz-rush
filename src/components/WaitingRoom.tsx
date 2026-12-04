import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { Hand, Users } from 'lucide-react'
import type { PlayerSummary } from '@/data/types'
import { PlayerGrid } from './PlayerGrid'

/** Shared lobby body: animated player roster + waiting message. */
export function WaitingRoom({
  players,
  online,
  highlightId,
  onRemove,
  maxPlayers,
  emptyHint = 'Players will pop up here as they join.',
  children,
}: {
  players: PlayerSummary[]
  online?: Set<string>
  highlightId?: string
  onRemove?: (player: PlayerSummary) => void
  maxPlayers?: number
  emptyHint?: string
  children?: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4" aria-live="polite">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Users className="size-5 text-electric" />
          <motion.span key={players.length} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="tabular-nums">
            {players.length}
          </motion.span>
          {maxPlayers ? <span className="text-muted-foreground">/ {maxPlayers}</span> : null}
          <span>player{players.length === 1 ? '' : 's'}</span>
        </h2>
        {children}
      </div>
      {players.length === 0 ? (
        <div className="glass flex flex-col items-center gap-3 rounded-3xl py-14 text-center">
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={settle(2.2, { ease: 'easeInOut' })}
            className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30"
            aria-hidden
          >
            <Hand className="size-8" />
          </motion.div>
          <p className="font-semibold">Waiting for players…</p>
          <p className="text-sm text-muted-foreground">{emptyHint}</p>
        </div>
      ) : (
        <PlayerGrid players={players} online={online} highlightId={highlightId} onRemove={onRemove} />
      )}
    </section>
  )
}
