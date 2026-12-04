import { useMemo } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { Medal, Trophy } from 'lucide-react'
import type { LeaderboardEntry, TeamStanding } from '@/data/types'
import { TEAMS, teamName } from '@/game/avatars'
import { cn } from '@/lib/utils'
import { CountUp } from './CountUp'
import { PlayerAvatar } from './PlayerAvatar'

/** Medals for the top three: brand accent, silver, bronze (the rank is also in the label). */
const MEDAL = ['text-electric', 'text-muted-foreground', 'text-warning']

/**
 * Each player's rank as last shown on any board in this tab. Boards come and go
 * (scores can be hidden between reveals), so this outlives them: the board that
 * appears after a reveal can still show who climbed.
 */
const lastRanks = new Map<string, number>()

/** Places moved since the last board, per player (positive = up). Stable until a rank changes. */
function useRankMoves(entries: LeaderboardEntry[]): Map<string, number> {
  const signature = entries.map((e) => `${e.player_id}:${e.rank}`).join('|')
  return useMemo(() => {
    const moves = new Map<string, number>()
    for (const e of entries) {
      const before = lastRanks.get(e.player_id)
      if (before !== undefined && before !== e.rank) moves.set(e.player_id, before - e.rank)
      lastRanks.set(e.player_id, e.rank)
    }
    return moves
    // Only a rank change matters; the entries array is new on every poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])
}

/** Animated ranking list — rows glide into their new positions as scores change. */
export function LiveLeaderboard({
  entries,
  highlightId,
  limit = 10,
  title = 'Leaderboard',
  size = 'md',
  className,
}: {
  entries: LeaderboardEntry[]
  highlightId?: string
  limit?: number
  title?: string
  size?: 'md' | 'lg'
  className?: string
}) {
  const shown = entries.slice(0, limit)
  const moves = useRankMoves(entries)
  return (
    <section className={cn('glass rounded-3xl p-4 md:p-5', className)} aria-label={title}>
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold tracking-widest text-muted-foreground uppercase">
        <Trophy className="size-4 text-electric" /> {title}
      </h3>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No scores yet — let the games begin!</p>
      ) : (
        <LayoutGroup>
          <ol className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {shown.map((e, i) => (
                <motion.li
                  key={e.player_id}
                  layout
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  // The stagger is for the entrance only; moving to a new rank starts at once.
                  transition={{ type: 'spring', stiffness: 350, damping: 30, delay: i * 0.03, layout: { type: 'spring', stiffness: 350, damping: 30 } }}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl bg-overlay/[0.04] px-3',
                    size === 'lg' ? 'py-3' : 'py-2',
                    e.player_id === highlightId && 'bg-primary/12 ring-1 ring-primary dark:bg-primary/25',
                  )}
                >
                  <span className="grid w-8 place-items-center text-lg font-black tabular-nums">
                    {MEDAL[e.rank - 1] ? (
                      <Medal className={cn('size-6', MEDAL[e.rank - 1])} aria-label={`Rank ${e.rank}`} />
                    ) : (
                      e.rank
                    )}
                  </span>
                  <PlayerAvatar avatar={e.avatar} size={size === 'lg' ? 'md' : 'sm'} />
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate font-bold', size === 'lg' && 'text-lg')}>{e.nickname}</p>
                    {e.team ? <p className="truncate text-xs text-muted-foreground">{teamName(e.team)}</p> : null}
                  </div>
                  <RankMove by={moves.get(e.player_id)} rank={e.rank} />
                  <span className={cn('font-black tabular-nums', size === 'lg' ? 'text-2xl' : 'text-lg')}>
                    <CountUp value={e.score} />
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </LayoutGroup>
      )}
    </section>
  )
}

/** "▲2" / "▼1" beside a player who changed places; it fades after a couple of seconds. */
function RankMove({ by, rank }: { by: number | undefined; rank: number }) {
  if (!by) return null
  return (
    <motion.span
      key={`${rank}:${by}`}
      initial={{ opacity: 0, y: by > 0 ? 6 : -6 }}
      animate={{ opacity: [0, 1, 1, 0], y: 0 }}
      transition={{ duration: 2.6, times: [0, 0.1, 0.8, 1], y: { duration: 0.3 } }}
      className={cn('text-xs font-black tabular-nums', by > 0 ? 'text-success' : 'text-destructive')}
      aria-hidden
    >
      {by > 0 ? '▲' : '▼'}
      {Math.abs(by)}
    </motion.span>
  )
}

export function TeamLeaderboard({ teams, className }: { teams: TeamStanding[]; className?: string }) {
  const max = Math.max(1, ...teams.map((t) => t.score))
  return (
    <section className={cn('glass rounded-3xl p-4 md:p-5', className)} aria-label="Team scores">
      <h3 className="mb-3 text-sm font-bold tracking-widest text-muted-foreground uppercase">Teams</h3>
      <ol className="flex flex-col gap-3">
        {teams.map((t) => {
          const def = TEAMS.find((x) => x.id === t.team)
          const TeamIcon = def?.icon
          return (
            <li key={t.team}>
              <div className="mb-1 flex items-center justify-between text-sm font-semibold">
                <span className="flex items-center gap-1.5">
                  {TeamIcon && <TeamIcon className="size-4" style={{ color: def?.color }} aria-hidden />}
                  {def?.name ?? `Team ${t.team}`} <span className="text-muted-foreground">· {t.players}</span>
                </span>
                <span className="font-black tabular-nums">{t.score.toLocaleString()}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-overlay/10">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: def?.color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(t.score / max) * 100}%` }}
                  transition={{ type: 'spring', stiffness: 60, damping: 15 }}
                />
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
