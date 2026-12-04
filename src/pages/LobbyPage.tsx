import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { Hand, KeyRound, LogOut, PartyPopper, Play, Users, Wifi, WifiOff, X } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { QuizRushMark } from '@/components/BrandLogo'
import { ErrorPanel } from '@/components/Feedback'
import { HostLobbySkeleton, PhoneLobbySkeleton } from '@/components/Skeletons'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { QRCodeDisplay } from '@/components/QRCodeDisplay'
import { RoomCodeDisplay } from '@/components/RoomCodeDisplay'
import { SessionStatusBadge } from '@/components/SessionStatusBadge'
import { WaitingRoom } from '@/components/WaitingRoom'
import { QuizRushError } from '@/data/errors'
import { leaveSession } from '@/data/player'
import { clearCredentials, loadCredentials } from '@/data/playerStorage'
import type { PlayerCredentials } from '@/data/types'
import { teamName } from '@/game/avatars'
import { joinUrl } from '@/game/engine'
import { useAuth } from '@/hooks/useAuth'
import { useHostActions } from '@/hooks/useHostActions'
import { useLiveGame } from '@/hooks/useLiveGame'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

/**
 * /lobby/:sessionId — the waiting room. Players with saved credentials for
 * this session see the player lobby; otherwise a signed-in host sees the
 * host lobby (authorised by the database).
 */
export default function LobbyPage() {
  const { sessionId = '' } = useParams()
  const { user, loading } = useAuth()
  const creds = useMemo(() => loadCredentials(sessionId), [sessionId])
  if (creds) return <PlayerLobby sessionId={sessionId} creds={creds} />
  if (loading) return <HostLobbySkeleton />
  if (user) return <HostLobby sessionId={sessionId} />
  return <Navigate to="/join" replace />
}

function HostLobby({ sessionId }: { sessionId: string }) {
  const navigate = useNavigate()
  const { state, error, connected, online, refetch } = useLiveGame(sessionId, 'host')
  usePageTitle(state ? `Lobby: ${state.session.title}` : 'Lobby')
  const actions = useHostActions(sessionId)
  const opened = useRef(false)
  // Set while the host cancels from the lobby: they go to the dashboard, not the results page.
  const cancelling = useRef(false)

  useEffect(() => {
    if (state?.session.status === 'created' && !opened.current) {
      opened.current = true
      actions.open.mutate([])
    }
    if (state && (state.session.status === 'in_progress' || state.session.status === 'paused')) navigate(`/host/${sessionId}`, { replace: true })
    if (state?.session.status === 'completed' && !cancelling.current) navigate(`/results/${sessionId}`, { replace: true })
  }, [state, sessionId, navigate, actions.open])

  if (error) {
    const code = error instanceof QuizRushError ? error.code : ''
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorPanel
          title={code === 'not_session_host' ? 'This is not your game' : 'Could not load the lobby'}
          message={code === 'not_session_host' ? 'Only the host who created this game can open its lobby. Joining as a player? Use the PIN.' : error.message}
          onRetry={refetch}
        />
      </div>
    )
  }
  if (!state) return <HostLobbySkeleton />

  const s = state.session
  const url = joinUrl(s.pin)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-8">
        <Link to="/dashboard" aria-label="Back to dashboard">
          <QuizRushMark />
        </Link>
        <div className="flex items-center gap-3">
          <ConnectionPill connected={connected} />
          <SessionStatusBadge session={s} />
        </div>
      </header>
      <main className="pb-safe-corner mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-4 md:px-8 lg:grid-cols-[minmax(0,420px)_1fr] xl:grid-cols-[minmax(0,540px)_1fr]">
        <motion.section
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex flex-col items-center gap-6 text-center lg:sticky lg:top-6 lg:h-fit"
        >
          <div>
            <p className="text-sm font-black tracking-[0.25em] text-electric uppercase">
              {s.mode.name}
            </p>
            <h1 className="mt-1 text-3xl font-black md:text-4xl">{s.title}</h1>
            <p className="mt-2 text-muted-foreground">
              Join at <span className="font-semibold text-foreground [overflow-wrap:anywhere]">{url.replace(/^https?:\/\//, '').replace(/\/join.*$/, '/join')}</span>
            </p>
          </div>
          <RoomCodeDisplay pin={s.pin} size="xl" />
          <QRCodeDisplay url={url} size={200} />
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            {[
              s.mode.engine === 'lie' && s.settings.use_player_submissions ? `${Math.round(s.settings.submission_seconds / 60)} min to write` : `${s.settings.rounds} question${s.settings.rounds === 1 ? '' : 's'}`,
              `${s.settings.duration_seconds}s per question`,
              s.settings.teams ? `${s.settings.teams} teams` : 'Solo play',
              { always: 'Live scores', after_reveal: 'Scores after reveals', end: 'Scores at the end' }[s.settings.leaderboard],
            ].map((chip) => (
              <span key={chip} className="rounded-full bg-overlay/10 px-3 py-1 font-semibold">
                {chip}
              </span>
            ))}
          </div>
        </motion.section>

        <section className="flex flex-col gap-6">
          <WaitingRoom
            players={state.players}
            online={online}
            maxPlayers={s.settings.max_players}
            onRemove={(p) => actions.remove.mutate([p.id])}
            emptyHint="Share the PIN or QR code — players appear here instantly."
          />
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass bottom-safe-corner sticky flex flex-col items-center gap-3 rounded-3xl p-4 sm:flex-row"
          >
            <p className="flex-1 text-sm text-muted-foreground tabular-nums">
              {state.players.length === 0
                ? 'Waiting for the first player to join…'
                : `${state.players.length} ready to play. Start when everyone's in!`}
            </p>
            <Button
              variant="ghost"
              onClick={() => {
                cancelling.current = true
                actions.end.mutate([], {
                  onSuccess: () => navigate('/dashboard', { replace: true }),
                  onError: () => {
                    cancelling.current = false
                  },
                })
              }}
              disabled={actions.busy}
            >
              <X className="size-4" /> Cancel game
            </Button>
            <motion.div animate={state.players.length > 0 ? { scale: [1, 1.04, 1] } : undefined} transition={settle(1.8)}>
              <Button
                size="lg"
                disabled={state.players.length === 0 || actions.busy}
                onClick={() =>
                  actions.start.mutate([], {
                    onSuccess: () => navigate(`/host/${sessionId}`),
                  })
                }
                className="h-13 px-8 text-base"
              >
                <Play className="size-5 fill-current" /> Start game
              </Button>
            </motion.div>
          </motion.div>
        </section>
      </main>
    </div>
  )
}

function PlayerLobby({ sessionId, creds }: { sessionId: string; creds: PlayerCredentials }) {
  const navigate = useNavigate()
  const { state, error, hostOnline, connected, refetch } = useLiveGame(sessionId, 'player', creds)
  usePageTitle(state ? `Waiting to start: ${state.session.title}` : 'Lobby')

  useEffect(() => {
    if (!state) return
    if (state.session.status === 'in_progress' || state.session.status === 'paused') navigate(`/play/${sessionId}`, { replace: true })
    if (state.session.status === 'completed') navigate(`/results/${sessionId}`, { replace: true })
  }, [state, sessionId, navigate])

  if (error) return <PlayerAccessError error={error} sessionId={sessionId} onRetry={refetch} />
  if (!state?.me) return <PhoneLobbySkeleton />

  const me = state.me
  const others = state.players.filter((p) => p.id !== me.id)

  return (
    <div className="pb-safe-corner flex min-h-dvh flex-col items-center gap-6 px-4 pt-6">
      <div className="flex w-full max-w-md items-center justify-between">
        <QuizRushMark size="sm" />
        <ConnectionPill connected={connected} />
      </div>
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 16 }}
        className="glass flex w-full max-w-md flex-col items-center gap-3 rounded-[2rem] p-8 text-center"
      >
        <motion.div animate={{ y: [0, -10, 0] }} transition={settle(2.4, { ease: 'easeInOut' })}>
          <PlayerAvatar avatar={me.avatar} size="xl" />
        </motion.div>
        <h1 className="text-3xl font-black">{me.nickname}</h1>
        {me.team ? <p className="font-semibold text-electric">{teamName(me.team)}</p> : null}
        <p className="flex items-center gap-2 text-lg font-bold">
          You're in! <PartyPopper className="size-5 text-electric" aria-hidden />
        </p>
        <p className="text-muted-foreground">{state.session.title}</p>
        <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping-few rounded-full bg-electric opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-electric" />
          </span>
          {hostOnline ? 'Waiting for the host to start…' : 'Waiting for the host…'}
        </div>
      </motion.div>
      <section className="w-full max-w-md">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-muted-foreground tabular-nums">
          <Users className="size-4" /> {state.session.player_count} in the room
        </h2>
        <div className="flex flex-wrap gap-2">
          {others.slice(0, 60).map((p, i) => (
            <motion.span
              key={p.id}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: Math.min(i * 0.03, 0.6), type: 'spring', stiffness: 400, damping: 18 }}
              className="glass flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-semibold"
            >
              <PlayerAvatar avatar={p.avatar} size="xs" />
              {p.nickname}
            </motion.span>
          ))}
        </div>
      </section>
      <Button
        variant="ghost"
        className="mt-auto text-muted-foreground"
        onClick={async () => {
          try {
            await leaveSession(creds)
          } catch {
            /* leaving is best-effort */
          }
          clearCredentials(sessionId)
          toast('You left the game')
          navigate('/join')
        }}
      >
        <LogOut className="size-4" /> Leave game
      </Button>
    </div>
  )
}

export function ConnectionPill({ connected }: { connected: boolean }) {
  return (
    <span
      role="status"
      className={cn(
        'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        connected ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning',
      )}
      title={connected ? 'Connected — the game updates automatically' : 'Connection lost — retrying'}
    >
      {connected ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
      {connected ? 'Online' : 'Reconnecting'}
    </span>
  )
}

export function PlayerAccessError({ error, sessionId, onRetry }: { error: Error; sessionId: string; onRetry: () => void }) {
  const code = error instanceof QuizRushError ? error.code : ''
  const fatal = code === 'not_a_player' || code === 'player_removed'
  useEffect(() => {
    if (fatal) clearCredentials(sessionId)
  }, [fatal, sessionId])
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      {fatal ? (
        <div className="glass flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
          <span className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30" aria-hidden>
            {code === 'player_removed' ? <Hand className="size-8" /> : <KeyRound className="size-8" />}
          </span>
          <h2 className="text-xl font-bold">{error.message}</h2>
          <Button asChild>
            <Link to="/join">Join a game</Link>
          </Button>
        </div>
      ) : (
        <ErrorPanel message={error.message} onRetry={onRetry} />
      )}
    </div>
  )
}
