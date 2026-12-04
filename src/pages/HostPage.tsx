import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { SCREEN_IN, settle } from '@/lib/motion'
import { Eye, EyeOff, Gift, Maximize, Pause, Users, VenetianMask } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { QuizRushMark } from '@/components/BrandLogo'
import { CountdownTimer, GetReadyCountdown } from '@/components/CountdownTimer'
import { ErrorPanel } from '@/components/Feedback'
import { HostGameSkeleton } from '@/components/Skeletons'
import { HostGameControls } from '@/components/HostGameControls'
import { LiveLeaderboard, TeamLeaderboard } from '@/components/LiveLeaderboard'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { PlayerGrid } from '@/components/PlayerGrid'
import { ResultReveal } from '@/components/ResultReveal'
import { SessionStatusBadge } from '@/components/SessionStatusBadge'
import type { GameState, PlayerSummary } from '@/data/types'
import { deriveStage, formatPin, percent } from '@/game/engine'
import { describeAnswer, HostRound } from '@/game/rounds/HostRound'
import { useAuth } from '@/hooks/useAuth'
import { useHostActions } from '@/hooks/useHostActions'
import { useLiveGame } from '@/hooks/useLiveGame'
import { useServerNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { ConnectionPill } from './LobbyPage'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function HostPage() {
  const { sessionId = '' } = useParams()
  const { user, loading } = useAuth()
  if (loading) return <HostGameSkeleton />
  if (!user) return <Navigate to={`/login?next=/host/${sessionId}`} replace />
  return <HostGame sessionId={sessionId} />
}

function HostGame({ sessionId }: { sessionId: string }) {
  const navigate = useNavigate()
  const { state, error, connected, online, refetch } = useLiveGame(sessionId, 'host')
  usePageTitle(state ? `Hosting: ${state.session.title}` : 'Hosting')
  const actions = useHostActions(sessionId)
  const now = useServerNow(250)
  const [showBoard, setShowBoard] = useState(false)
  const [peek, setPeek] = useState(false)
  const [bonusFor, setBonusFor] = useState<PlayerSummary | null>(null)

  const status = state?.session.status
  useEffect(() => {
    if (status === 'created' || status === 'waiting') navigate(`/lobby/${sessionId}`, { replace: true })
    if (status === 'completed') navigate(`/results/${sessionId}`, { replace: true })
  }, [status, sessionId, navigate])
  // New round → hide the private answer peek again.
  useEffect(() => setPeek(false), [state?.round?.id])

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorPanel message={error.message} onRetry={refetch} />
      </div>
    )
  }
  if (!state) return <HostGameSkeleton />

  const s = state.session
  const round = state.round
  const stage = deriveStage(state, now)
  const isLastRound = s.phase === 'rounds' && round !== null && round.index >= s.round_count
  const answer = describeAnswer(state)

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-6">
        <Link to="/dashboard" aria-label="Dashboard">
          <QuizRushMark size="sm" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{s.title}</p>
          <p className="text-xs text-muted-foreground">
            {s.mode.name}
            {s.phase === 'rounds' && round ? ` · Question ${round.index} of ${s.round_count}` : ''}
          </p>
        </div>
        <span className="glass hidden rounded-full px-3 py-1 font-mono text-sm font-black tracking-widest sm:inline" title="Late joiners can use this PIN">
          PIN {formatPin(s.pin)}
        </span>
        <span className="flex items-center gap-1 text-sm font-semibold tabular-nums" title="Players online">
          <Users className="size-4 text-electric" /> {online.size}/{s.player_count}
        </span>
        <ConnectionPill connected={connected} />
        <SessionStatusBadge session={s} />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Full screen"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
        >
          <Maximize className="size-4" />
        </Button>
      </header>

      <div className="mx-auto grid w-full max-w-[1500px] flex-1 grid-cols-1 gap-6 px-4 pb-44 md:px-6 xl:pb-28 xl:grid-cols-[1fr_340px]">
        <main className="flex min-w-0 flex-col gap-5">
          {/* Progress + timer strip */}
          {(stage === 'answering' || stage === 'get_ready') && round?.kind === 'discussion' && (
            <div className="flex items-center gap-4">
              <p className="flex-1 text-sm font-semibold" role="status">
                Discussion question: nothing to answer on phones. Press <strong>Reveal now</strong> when the room is ready.
              </p>
              {stage === 'answering' && <CountdownTimer endsAt={round.ends_at} totalSeconds={round.duration_seconds} pausedAt={s.paused_at} />}
            </div>
          )}
          {(stage === 'answering' || stage === 'get_ready') && round && round.kind !== 'discussion' && (
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="mb-1 flex justify-between text-sm font-semibold tabular-nums">
                  <span>
                    {round.answered_count} / {round.eligible_count} answered
                  </span>
                  <span className="text-muted-foreground">{percent(round.answered_count, round.eligible_count)}%</span>
                </div>
                <Progress value={percent(round.answered_count, round.eligible_count)} className="h-2.5" aria-label="Players answered" />
              </div>
              {stage === 'answering' && <CountdownTimer endsAt={round.ends_at} totalSeconds={round.duration_seconds} pausedAt={s.paused_at} />}
            </div>
          )}

          {/* Enter-only stage change: results show the moment they arrive, with no exit to wait for. */}
          <motion.div key={`${stage}-${round?.id ?? s.phase}`} {...SCREEN_IN} className="flex flex-col gap-5">
              {stage === 'submissions' && <SubmissionsStage state={state} online={online} />}
              {stage === 'get_ready' && round && (
                <>
                  <GetReadyCountdown opensAt={round.opens_at!} title={`Question ${round.index} of ${s.round_count}`} />
                  {s.mode.engine === 'quiz' && <HostRound state={state} />}
                </>
              )}
              {stage === 'answering' && round && <HostRound state={state} />}
              {stage === 'revealed' && round && (
                <>
                  <h2 className="text-center text-sm font-bold tracking-[0.25em] text-muted-foreground uppercase">
                    Question {round.index} results
                  </h2>
                  {round.results?.type !== 'discussion' && round.results?.type !== 'poll' && <HostRound state={state} promptOnly />}
                  <ResultReveal round={round} />
                </>
              )}
              {stage === 'paused' && (
                <div className="glass flex flex-col items-center gap-3 rounded-3xl py-16 text-center">
                  <motion.span
                    animate={{ scale: [1, 1.15, 1] }}
                    transition={settle(1.6)}
                    className="grid size-20 place-items-center rounded-3xl bg-primary/15 text-primary ring-1 ring-primary/30"
                    aria-hidden
                  >
                    <Pause className="size-10 fill-current" />
                  </motion.span>
                  <h2 className="text-3xl font-black">Game paused</h2>
                  <p className="text-muted-foreground">Timers are frozen. Resume when you're ready.</p>
                </div>
              )}
              {stage === 'between_rounds' && (
                <div className="glass rounded-3xl py-16 text-center text-xl font-bold">Ready for the next question?</div>
              )}
          </motion.div>

          {/* Private answer peek (host device only) */}
          {answer && stage !== 'revealed' && (
            <div className="flex items-center justify-center gap-2 text-sm">
              <Button variant="ghost" size="sm" onClick={() => setPeek((p) => !p)}>
                {peek ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {peek ? 'Hide answer' : 'Peek answer (only you)'}
              </Button>
              {peek && <span className="rounded-full bg-overlay/10 px-3 py-1 font-semibold">{answer}</span>}
            </div>
          )}
        </main>

        {/* Side panel */}
        <aside className="flex flex-col gap-4">
          {(showBoard || stage === 'revealed') && state.leaderboard && (
            <>
              <LiveLeaderboard entries={state.leaderboard} limit={8} />
              {state.teams && state.teams.length > 0 && <TeamLeaderboard teams={state.teams} />}
            </>
          )}
          <section className="glass rounded-3xl p-4">
            <h3 className="mb-3 flex items-center justify-between gap-3 text-sm font-bold tracking-widest text-muted-foreground uppercase">
              Players
              <span className="flex items-center gap-1 text-xs font-medium tracking-normal normal-case">
                tap <Gift className="size-3.5 text-electric" aria-label="the gift icon" /> to award a creativity bonus
              </span>
            </h3>
            <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto pr-1">
              {state.players.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-overlay/5">
                  <PlayerAvatar avatar={p.avatar} size="xs" online={online.has(p.id)} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.nickname}</span>
                  <span className="text-xs font-black tabular-nums">{p.score ?? 0}</span>
                  <button
                    type="button"
                    onClick={() => setBonusFor(p)}
                    className="rounded-lg p-1 text-muted-foreground hover:bg-overlay/10 hover:text-electric"
                    aria-label={`Award bonus to ${p.nickname}`}
                  >
                    <Gift className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* Controls */}
      <div className="bottom-safe-corner fixed inset-x-0 z-30 flex justify-center px-3 xl:bottom-3">
        <HostGameControls
          stage={stage}
          isLastRound={isLastRound}
          busy={actions.busy}
          pending={
            actions.reveal.isPending
              ? 'reveal'
              : actions.next.isPending
                ? 'next'
                : actions.pause.isPending
                  ? 'pause'
                  : actions.resume.isPending
                    ? 'resume'
                    : actions.close.isPending
                      ? 'close'
                      : null
          }
          showLeaderboard={showBoard}
          onReveal={() => actions.reveal.mutate([])}
          onNext={() => actions.next.mutate([round?.id ?? null])}
          onPause={() => actions.pause.mutate([])}
          onResume={() => actions.resume.mutate([])}
          onEnd={() => actions.end.mutate([])}
          onToggleLeaderboard={() => setShowBoard((b) => !b)}
          onCloseSubmissions={() => actions.close.mutate([])}
        />
      </div>

      <BonusDialog
        player={bonusFor}
        max={s.settings.scoring.creativity_max}
        onClose={() => setBonusFor(null)}
        onAward={(points) => {
          if (bonusFor) actions.bonus.mutate([bonusFor.id, points, 'Creativity'])
          setBonusFor(null)
        }}
      />
    </div>
  )
}

function SubmissionsStage({ state, online }: { state: GameState; online: Set<string> }) {
  const s = state.session
  const submitted = s.submission_count ?? 0
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <motion.div
        animate={{ rotate: [0, -8, 8, 0] }}
        transition={settle(3)}
        className="bg-primary grid size-24 place-items-center rounded-3xl text-primary-foreground"
        aria-hidden
      >
        <VenetianMask className="size-12" />
      </motion.div>
      <h2 className="text-3xl font-black md:text-5xl">Write two truths and a lie!</h2>
      <p className="max-w-xl text-lg text-muted-foreground">
        Everyone is writing three statements on their phone and secretly marking the lie. Voting starts when the timer ends — or
        when you start it.
      </p>
      {s.submissions_deadline && (
        <CountdownTimer endsAt={s.submissions_deadline} totalSeconds={s.settings.submission_seconds} pausedAt={s.paused_at} size={120} />
      )}
      <p className="text-2xl font-black tabular-nums">
        {submitted} / {s.player_count} submitted
      </p>
      <PlayerGrid players={state.players} online={online} showSubmitted className="w-full text-left" />
    </div>
  )
}

function BonusDialog({
  player,
  max,
  onClose,
  onAward,
}: {
  player: PlayerSummary | null
  max: number
  onClose: () => void
  onAward: (points: number) => void
}) {
  const options = [10, 25, max].filter((v, i, arr) => v > 0 && v <= max && arr.indexOf(v) === i)
  return (
    <Dialog open={Boolean(player)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gift className="size-5 text-electric" /> Creativity bonus
          </DialogTitle>
          <DialogDescription>
            Reward {player?.nickname} for a great answer, story or idea. Once per player per question.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-3">
          {options.map((pts) => (
            <Button key={pts} size="lg" className={cn('h-16 text-xl font-black tabular-nums', pts !== max && 'bg-primary/12 text-electric hover:bg-primary/20 dark:bg-primary/25 dark:hover:bg-primary/35')} onClick={() => onAward(pts)}>
              +{pts}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
