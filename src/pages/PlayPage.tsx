import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { SCREEN_IN, settle } from '@/lib/motion'
import { Eye, Flag, Pause, VenetianMask } from 'lucide-react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { ConfettiCelebration } from '@/components/ConfettiCelebration'
import { CountUp } from '@/components/CountUp'
import { CountdownTimer, GetReadyCountdown } from '@/components/CountdownTimer'
import { PhoneGameSkeleton } from '@/components/Skeletons'
import { LiveLeaderboard } from '@/components/LiveLeaderboard'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { ResultReveal } from '@/components/ResultReveal'
import { loadCredentials } from '@/data/playerStorage'
import type { GameState, PlayerCredentials } from '@/data/types'
import { deriveStage, hasAnswered, ordinal, revealOutcome, type RevealOutcome, type Stage } from '@/game/engine'
import { PlayerRound } from '@/game/rounds/PlayerRound'
import { SubmissionForm } from '@/game/rounds/SubmissionForm'
import { useLiveGame } from '@/hooks/useLiveGame'
import { useServerNow } from '@/hooks/useNow'
import { ConnectionPill, PlayerAccessError } from './LobbyPage'
import { usePageTitle } from '@/hooks/usePageTitle'

export default function PlayPage() {
  const { sessionId = '' } = useParams()
  const creds = useMemo(() => loadCredentials(sessionId), [sessionId])
  if (!creds) return <Navigate to="/join" replace />
  return <PlayerGame sessionId={sessionId} creds={creds} />
}

function PlayerGame({ sessionId, creds }: { sessionId: string; creds: PlayerCredentials }) {
  const navigate = useNavigate()
  const { state, error, connected, hostOnline, refetch } = useLiveGame(sessionId, 'player', creds)
  usePageTitle(state ? `Playing: ${state.session.title}` : 'Playing')
  const now = useServerNow(250)

  const status = state?.session.status
  useEffect(() => {
    if (status === 'created' || status === 'waiting') navigate(`/lobby/${sessionId}`, { replace: true })
    if (status === 'completed') {
      const t = window.setTimeout(() => navigate(`/results/${sessionId}`, { replace: true }), 1200)
      return () => window.clearTimeout(t)
    }
  }, [status, sessionId, navigate])

  if (error) return <PlayerAccessError error={error} sessionId={sessionId} onRetry={refetch} />
  if (!state?.me) return <PhoneGameSkeleton />

  const stage = deriveStage(state, now)
  const me = state.me
  const round = state.round

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Screen readers hear what changed (the visible screen swaps silently). */}
      <p role="status" className="sr-only">
        {announcement(state, stage)}
      </p>
      {/* Player status bar */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-4 py-2.5">
        <PlayerAvatar avatar={me.avatar} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{me.nickname}</p>
          <p className="text-xs text-muted-foreground">
            {state.session.phase === 'rounds' && round ? `Question ${round.index}/${state.session.round_count}` : state.session.mode.name}
            {me.rank ? ` · ${ordinal(me.rank)} place` : ''}
          </p>
        </div>
        <HeaderScore score={me.score} />
        <ConnectionPill connected={connected} />
      </header>

      {!hostOnline && connected && stage !== 'completed' && (
        <p className="bg-warning/15 px-4 py-1.5 text-center text-xs font-semibold text-warning">
          The host's screen is offline — the game continues on the server clock.
        </p>
      )}

      <main className="pb-safe-corner mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-5">
        {stage === 'answering' && round && round.kind === 'question' && round.ends_at && (
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-muted-foreground tabular-nums">
              {round.answered_count}/{round.eligible_count} answered
            </p>
            <CountdownTimer endsAt={round.ends_at} totalSeconds={round.duration_seconds} pausedAt={state.session.paused_at} size={64} />
          </div>
        )}
        {/*
          Enter-only stage change: the new stage fades in and nothing waits on an exit, so the
          answer buttons work from the first frame. Answering keeps the same card (the key has
          no "answered" part), so the choice locks in place instead of the card blanking.
        */}
        <motion.div key={`${stage}-${round?.id ?? state.session.phase}`} {...SCREEN_IN} className="flex flex-col gap-5">
          <StageView state={state} creds={creds} stage={stage} />
        </motion.div>
      </main>
    </div>
  )
}

/** The header score: counts up to the new total, and a "+N" floats off it. */
function HeaderScore({ score }: { score: number }) {
  const reduce = useReducedMotion()
  // The last score shown, to know what was just gained (state derived during render).
  const [seen, setSeen] = useState({ score, gain: 0, n: 0 })
  if (seen.score !== score) setSeen({ score, gain: score - seen.score, n: seen.n + 1 })
  return (
    <span className="relative text-xl font-black tabular-nums" aria-label={`${score} points`}>
      <CountUp value={score} />
      {/* A floating +N: motion only (the reveal card shows the points), gone once it has floated. */}
      {seen.gain > 0 && !reduce && (
        <motion.span
          key={seen.n}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: [0, 1, 1, 0], y: -22 }}
          transition={{ duration: 1.3, times: [0, 0.15, 0.7, 1], ease: 'easeOut' }}
          onAnimationComplete={() => setSeen((s) => (s.n === seen.n ? { ...s, gain: 0 } : s))}
          className="pointer-events-none absolute -top-2 right-0 text-sm font-black text-electric"
          aria-hidden
        >
          +{seen.gain}
        </motion.span>
      )}
    </span>
  )
}

/** One sentence per screen change, worded apart from the visible text. */
function announcement(state: GameState, stage: Stage): string {
  const round = state.round
  switch (stage) {
    case 'submissions':
      return 'Writing time: write two truths and a lie about yourself.'
    case 'get_ready':
      return round ? `Question ${round.index} starts in a moment.` : ''
    case 'answering':
      if (!round) return ''
      if (round.kind === 'discussion') return `Question ${round.index} is for discussion. Nothing to answer.`
      return hasAnswered(round) ? 'Your answer is in. Waiting for the reveal.' : `Question ${round.index} of ${state.session.round_count} is open.`
    case 'revealed':
      if (!round) return ''
      if (round.kind === 'discussion') return `Question ${round.index} is over.`
      return `Question ${round.index} result: ${REVEAL_MESSAGE[revealOutcome(round)]} ${round.my_points ?? 0} points.`
    case 'paused':
      return 'The host has paused the game.'
    case 'completed':
      return 'The game has ended. Loading the final results.'
    default:
      return 'Waiting for the next question.'
  }
}

function StageView({ state, creds, stage }: { state: GameState; creds: PlayerCredentials; stage: ReturnType<typeof deriveStage> }) {
  const round = state.round
  switch (stage) {
    case 'submissions':
      return <SubmissionForm state={state} creds={creds} />
    case 'get_ready':
      return <GetReadyCountdown opensAt={round!.opens_at!} title={`Question ${round!.index}`} />
    case 'answering':
      return <PlayerRound state={state} creds={creds} />
    case 'revealed':
      return <RevealView state={state} />
    case 'paused':
      return (
        <div className="glass flex flex-col items-center gap-3 rounded-3xl py-14 text-center">
          <motion.span
            animate={{ scale: [1, 1.15, 1] }}
            transition={settle(1.6)}
            className="grid size-20 place-items-center rounded-3xl bg-primary/15 text-primary ring-1 ring-primary/30"
            aria-hidden
          >
            <Pause className="size-10 fill-current" />
          </motion.span>
          <h2 className="text-2xl font-black">Paused</h2>
          <p className="text-muted-foreground">Hang tight — the host will resume shortly.</p>
        </div>
      )
    case 'completed':
      return (
        <div className="flex flex-col items-center gap-3 py-14 text-center">
          <ConfettiCelebration />
          <motion.span
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 14 }}
            className="bg-primary grid size-20 place-items-center rounded-3xl text-primary-foreground"
            aria-hidden
          >
            <Flag className="size-10" />
          </motion.span>
          <h2 className="text-3xl font-black">That's a wrap!</h2>
          <p className="text-muted-foreground">Loading the final results…</p>
        </div>
      )
    default:
      return (
        <div className="flex flex-col items-center gap-3 py-14 text-center">
          <motion.span
            animate={{ y: [0, -10, 0] }}
            transition={settle(2)}
            className="grid size-20 place-items-center rounded-3xl bg-primary/15 text-primary ring-1 ring-primary/30"
            aria-hidden
          >
            <Eye className="size-10" />
          </motion.span>
          <h2 className="text-2xl font-black">Eyes on the host screen</h2>
          <p className="text-muted-foreground">The next question is coming up…</p>
        </div>
      )
  }
}

const REVEAL_MESSAGE: Record<RevealOutcome, string> = {
  right: 'Nice one!',
  wrong: 'Not this time — keep going!',
  voted: 'Thanks for voting!',
  missed: 'You missed this one — no penalty!',
  author_fooled: 'Your statements kept them guessing!',
  author_spotted: 'They saw right through you!',
  author_no_votes: 'Nobody voted on your statements this time.',
}

function RevealView({ state }: { state: GameState }) {
  const round = state.round!
  const points = round.my_points ?? 0
  const outcome = revealOutcome(round)
  const won = outcome === 'right' || outcome === 'author_fooled'
  // Two Truths gives taking-part points to wrong guessers and to every author.
  const consolation = !won && round.results?.type === 'lie' && points > 0
  return (
    <>
      {won && <ConfettiCelebration pieces={70} />}
      {round.kind === 'question' && (
        <motion.div
          initial={{ scale: 0.4, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 14 }}
          className={
            won || outcome === 'voted'
              ? 'bg-primary rounded-3xl p-5 text-center text-primary-foreground'
              : 'glass rounded-3xl p-5 text-center'
          }
        >
          <p className="flex justify-center text-4xl font-black tabular-nums">
            {points > 0 ? `+${points}` : round.is_mine ? <VenetianMask className="size-10" aria-label="Your statements" /> : '+0'}
          </p>
          <p className="font-semibold">{REVEAL_MESSAGE[outcome]}</p>
          {consolation && <p className="mt-1 text-sm text-muted-foreground">Points for taking part</p>}
        </motion.div>
      )}
      <ResultReveal round={round} size="md" />
      {state.leaderboard && <LiveLeaderboard entries={state.leaderboard} highlightId={state.me?.id} limit={5} title="Top players" />}
    </>
  )
}
