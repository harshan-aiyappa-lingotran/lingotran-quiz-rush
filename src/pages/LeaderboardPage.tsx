import { useCallback } from 'react'
import { motion } from 'framer-motion'
import { EyeOff } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { QuizRushMark } from '@/components/BrandLogo'
import { ErrorPanel } from '@/components/Feedback'
import { ResultsSkeleton } from '@/components/Skeletons'
import { LiveLeaderboard, TeamLeaderboard } from '@/components/LiveLeaderboard'
import { SessionStatusBadge } from '@/components/SessionStatusBadge'
import { WinnerPodium } from '@/components/WinnerPodium'
import { getLeaderboard } from '@/data/player'
import { useSessionSignals } from '@/hooks/useSessionSignals'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Big-screen live leaderboard — safe to project; respects the host's visibility setting. */
export default function LeaderboardPage() {
  const { sessionId = '' } = useParams()
  const queryClient = useQueryClient()
  const key = ['leaderboard', sessionId]
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: key,
    queryFn: () => getLeaderboard(sessionId),
    refetchInterval: (q) => (q.state.data?.session.status === 'completed' ? false : 10_000),
  })
  usePageTitle(data ? `Leaderboard: ${data.session.title}` : 'Leaderboard')
  const onSignal = useCallback(() => void queryClient.invalidateQueries({ queryKey: ['leaderboard', sessionId] }), [queryClient, sessionId])
  useSessionSignals(sessionId, onSignal, data?.session.status !== 'completed')

  if (isLoading) return <ResultsSkeleton label="Loading the leaderboard…" />
  if (error || !data) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorPanel message={error?.message ?? 'Leaderboard not found'} onRetry={() => void refetch()} />
      </div>
    )
  }

  const s = data.session
  return (
    <div className="pb-safe-corner flex min-h-dvh flex-col gap-8 px-4 pt-6 md:px-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <QuizRushMark />
        <div className="text-center">
          <h1 className="text-2xl font-black md:text-4xl">{s.title}</h1>
          <p className="text-sm text-muted-foreground">
            {s.mode.name}
            {s.round_index ? ` · Question ${s.round_index} of ${s.round_count}` : ''} · {s.player_count} players
          </p>
        </div>
        <SessionStatusBadge session={{ status: s.status, phase: s.phase, end_reason: null }} />
      </header>

      {!data.visible || !data.leaderboard ? (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass mx-auto flex max-w-lg flex-col items-center gap-3 rounded-3xl p-10 text-center">
          <EyeOff className="size-10 text-muted-foreground" />
          <h2 className="text-2xl font-black">Scores are under wraps</h2>
          <p className="text-muted-foreground">
            {s.leaderboard === 'end' ? 'The host will reveal the leaderboard at the end.' : 'The leaderboard appears after each reveal.'}
          </p>
        </motion.div>
      ) : (
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 lg:grid-cols-[1fr_1fr]">
          <div className="flex flex-col justify-end">
            <WinnerPodium entries={data.leaderboard} intro={s.status === 'completed'} />
          </div>
          <div className="flex flex-col gap-4">
            <LiveLeaderboard entries={data.leaderboard} limit={12} size="lg" />
            {data.teams && data.teams.length > 0 && <TeamLeaderboard teams={data.teams} />}
          </div>
        </div>
      )}

      <footer className="mt-auto flex flex-col items-center gap-3">
        {s.status === 'completed' && (
          <Button asChild>
            <Link to={`/results/${sessionId}`}>See final results & awards</Link>
          </Button>
        )}
      </footer>
    </div>
  )
}
