import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { Crown } from 'lucide-react'
import type { LeaderboardEntry } from '@/data/types'
import { podiumOrder } from '@/game/engine'
import { cn } from '@/lib/utils'
import { PlayerAvatar } from './PlayerAvatar'

const HEIGHTS = ['h-28 md:h-36', 'h-40 md:h-52', 'h-20 md:h-28']
// 2nd, 1st, 3rd — solid brand steps; height and the place number carry the rank.
const COLORS = [
  'bg-lingotran-200 text-lingotran-900 dark:bg-lingotran-800 dark:text-lingotran-50',
  'bg-primary text-primary-foreground',
  'bg-lingotran-100 text-lingotran-900 dark:bg-lingotran-900 dark:text-lingotran-100',
]
const PLACE = [2, 1, 3]

/**
 * Top-three podium. With `intro` (the final results) it rises 3rd → 2nd → 1st
 * and is complete in about a second; without it (between questions) it is
 * simply there, so nobody waits to see who leads.
 */
export function WinnerPodium({
  entries,
  highlightId,
  intro = true,
}: {
  entries: LeaderboardEntry[]
  highlightId?: string
  intro?: boolean
}) {
  const order = podiumOrder(entries)
  const riseDelay = [0.3, 0.5, 0.1] // 2nd, 1st, 3rd
  return (
    <div className="flex items-end justify-center gap-2 md:gap-4" aria-label="Winner podium">
      {order.map((e, i) => (
        <div key={e?.player_id ?? `empty-${i}`} className="flex w-24 flex-col items-center md:w-40">
          {e && (
            <motion.div
              initial={intro ? { opacity: 0, y: 30, scale: 0.5 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: riseDelay[i]! + 0.2, type: 'spring', stiffness: 300, damping: 20 }}
              className="mb-2 flex flex-col items-center gap-1 text-center"
            >
              {PLACE[i] === 1 && (
                <motion.span
                  animate={{ rotate: [-8, 8, -8], y: [0, -4, 0] }}
                  transition={settle(2.4)}
                  className="text-electric"
                >
                  <Crown className="size-8 fill-current" />
                </motion.span>
              )}
              <PlayerAvatar avatar={e.avatar} size={PLACE[i] === 1 ? 'xl' : 'lg'} />
              <span
                className={cn(
                  'max-w-full truncate font-extrabold',
                  PLACE[i] === 1 ? 'text-lg md:text-xl' : 'text-sm md:text-base',
                  e.player_id === highlightId && 'text-electric',
                )}
              >
                {e.nickname}
              </span>
              <span className="text-sm font-black text-muted-foreground tabular-nums">{e.score.toLocaleString()}</span>
            </motion.div>
          )}
          <motion.div
            initial={intro ? { scaleY: 0 } : false}
            animate={{ scaleY: 1 }}
            transition={{ delay: riseDelay[i], type: 'spring', stiffness: 170, damping: 20 }}
            style={{ originY: 1 }}
            className={cn(
              'grid w-full place-items-start justify-center rounded-t-2xl pt-3 text-3xl font-black tabular-nums md:text-4xl',
              HEIGHTS[i],
              COLORS[i],
              !e && 'opacity-30',
            )}
          >
            {PLACE[i]}
          </motion.div>
        </div>
      ))}
    </div>
  )
}
