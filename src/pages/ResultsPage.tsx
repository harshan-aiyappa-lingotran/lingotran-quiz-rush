import { useCallback, useMemo } from 'react'
import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { BarChart3, Clock, Gamepad2, Hourglass, LayoutDashboard, RotateCcw, Target, Trophy, Users } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { QuizRushMark } from '@/components/BrandLogo'
import { ConfettiCelebration } from '@/components/ConfettiCelebration'
import { ErrorPanel } from '@/components/Feedback'
import { ResultsSkeleton } from '@/components/Skeletons'
import { LiveLeaderboard, TeamLeaderboard } from '@/components/LiveLeaderboard'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { WinnerPodium } from '@/components/WinnerPodium'
import { getSessionResults } from '@/data/player'
import { loadCredentials } from '@/data/playerStorage'
import { awardVisual } from '@/game/awards'
import { ordinal } from '@/game/engine'
import { useSessionSignals } from '@/hooks/useSessionSignals'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function ResultsPage() {
  const { sessionId = '' } = useParams()
  const queryClient = useQueryClient()
  const creds = useMemo(() => loadCredentials(sessionId), [sessionId])
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['results', sessionId],
    queryFn: () => getSessionResults(sessionId),
    refetchInterval: (q) => (q.state.data?.ready ? false : 5_000),
  })
  usePageTitle(data ? `Results: ${data.session.title}` : 'Results')
  const onSignal = useCallback(() => void queryClient.invalidateQueries({ queryKey: ['results', sessionId] }), [queryClient, sessionId])
  useSessionSignals(sessionId, onSignal, !data?.ready)

  if (isLoading) return <ResultsSkeleton label="Tallying the scores…" />
  if (error || !data) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorPanel message={error?.message ?? 'Results not found'} onRetry={() => void refetch()} />
      </div>
    )
  }

  const s = data.session
  if (!data.ready) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="glass flex max-w-md flex-col items-center gap-3 rounded-3xl p-8">
          <motion.span
            animate={{ rotate: [0, 180, 180, 360] }}
            transition={settle(3, { ease: 'easeInOut' })}
            className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30"
            aria-hidden
          >
            <Hourglass className="size-8" />
          </motion.span>
          <h1 className="text-2xl font-black">The game is still on!</h1>
          <p className="text-muted-foreground">Final results appear here the moment {s.title} ends.</p>
          {creds && (
            <Button asChild>
              <Link to={`/play/${sessionId}`}>Back to the game</Link>
            </Button>
          )}
        </div>
      </div>
    )
  }

  const standings = data.standings ?? []
  const me = creds ? standings.find((e) => e.player_id === creds.playerId) : undefined
  const winner = standings[0]
  const stats = data.stats
  const duration =
    s.started_at && s.ended_at ? Math.max(1, Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000)) : null

  return (
    <div className="pb-safe-corner flex min-h-dvh flex-col gap-10 px-4 pt-6 md:px-10">
      {standings.length > 0 && <ConfettiCelebration pieces={120} />}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <QuizRushMark />
        <p className="text-sm font-semibold text-muted-foreground">
          {s.mode.name}
          {s.end_reason === 'cancelled' ? ' · cancelled' : s.end_reason === 'expired' ? ' · expired' : ''}
        </p>
      </header>

      <section className="flex flex-col items-center gap-3 text-center">
        <motion.p initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-sm font-bold tracking-[0.3em] text-electric uppercase">
          Final results
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 14 }}
          className="text-4xl font-black md:text-6xl"
        >
          {winner && winner.score > 0 ? (
            <>
              <Trophy className="mr-3 inline size-10 -translate-y-1 text-electric md:size-14" aria-hidden />
              <span className="text-electric">{winner.nickname}</span> wins!
            </>
          ) : (
            s.title
          )}
        </motion.h1>
        {me && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="glass rounded-full px-5 py-2 text-lg font-bold">
            You finished {ordinal(me.rank)} with {me.score.toLocaleString()} points
          </motion.p>
        )}
      </section>

      {standings.length > 0 ? (
        <WinnerPodium entries={standings} highlightId={creds?.playerId} />
      ) : (
        <p className="text-center text-muted-foreground">No players took part in this game.</p>
      )}

      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {stats && (
            // Bento: the head-count large in brand purple, the other numbers around it
            <section className="grid grid-cols-2 gap-4 sm:grid-cols-4" aria-label="Game statistics">
              {[
                { icon: Users, label: 'Players', value: stats.players },
                { icon: Gamepad2, label: 'Questions', value: stats.rounds_played },
                { icon: Target, label: 'Participation', value: `${stats.participation_rate}%` },
                duration ? { icon: Clock, label: 'Minutes', value: duration } : { icon: BarChart3, label: 'Answers', value: stats.answers },
              ].map(({ icon: Icon, label, value }, i) =>
                i === 0 ? (
                  <div
                    key={label}
                    className="col-span-2 flex flex-col justify-between gap-4 rounded-3xl bg-lingotran-700 p-5 text-white sm:row-span-2 md:p-6"
                  >
                    <span className="grid size-11 place-items-center rounded-2xl bg-white/15">
                      <Icon className="size-6" aria-hidden />
                    </span>
                    <div>
                      <span className="block text-5xl font-black tabular-nums md:text-6xl">{value}</span>
                      <span className="text-sm font-semibold text-white/85 md:text-base">{label}</span>
                    </div>
                  </div>
                ) : (
                  <div
                    key={label}
                    className={cn('bento-card flex flex-col gap-2 rounded-3xl p-4', i === 3 && 'col-span-2')}
                  >
                    <Icon className="size-5 text-electric" aria-hidden />
                    <span className="text-2xl font-black tabular-nums md:text-3xl">{value}</span>
                    <span className="text-xs text-muted-foreground">{label}</span>
                  </div>
                ),
              )}
            </section>
          )}
          {data.awards && data.awards.length > 0 && (
            <section aria-labelledby="awards-heading">
              <h2 id="awards-heading" className="mb-3 text-sm font-bold tracking-widest text-muted-foreground uppercase">
                Fun awards
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {data.awards.map((a, i) => {
                  const { icon: AwardIcon } = awardVisual(a.key)
                  return (
                  <motion.div
                    key={a.key}
                    initial={{ opacity: 0, rotateY: 90 }}
                    animate={{ opacity: 1, rotateY: 0 }}
                    transition={{ delay: 1.8 + i * 0.15, type: 'spring', stiffness: 200, damping: 18 }}
                    style={{ transformPerspective: 800 }}
                    className="bento-card flex items-center gap-3 rounded-3xl p-4"
                  >
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground" aria-hidden>
                      <AwardIcon className="size-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{a.title}</p>
                      <p className="flex items-center gap-1.5 truncate text-sm">
                        <PlayerAvatar avatar={a.player.avatar} size="xs" /> {a.player.nickname}
                      </p>
                      <p className="text-xs text-muted-foreground">{a.value}</p>
                    </div>
                  </motion.div>
                  )
                })}
              </div>
            </section>
          )}
          {data.team_standings && data.team_standings.length > 0 && <TeamLeaderboard teams={data.team_standings} />}
        </div>
        <LiveLeaderboard entries={standings} highlightId={creds?.playerId} limit={50} title="Final standings" />
      </div>

      <footer className="mt-auto flex flex-col items-center gap-4">
        <div className="flex flex-wrap justify-center gap-3">
          {data.is_host ? (
            <>
              <Button asChild>
                <Link to={`/games/${s.mode.id}`}>
                  <RotateCcw className="size-4" /> Host again
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/dashboard">
                  <LayoutDashboard className="size-4" /> Dashboard
                </Link>
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link to="/join">Join another game</Link>
            </Button>
          )}
        </div>
      </footer>
    </div>
  )
}
