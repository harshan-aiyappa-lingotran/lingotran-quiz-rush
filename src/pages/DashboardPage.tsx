import { motion } from 'framer-motion'
import { ArrowRight, BarChart3, Gamepad2, Library, PartyPopper, Radio, Trophy, Users } from 'lucide-react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DashboardHeader } from '@/components/DashboardHeader'
import { EmptyState, ErrorPanel } from '@/components/Feedback'
import { GameCard } from '@/components/GameCard'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { SessionStatusBadge } from '@/components/SessionStatusBadge'
import { getHostDashboard } from '@/data/host'
import type { HostSessionSummary } from '@/data/types'
import { BUILT_IN_MODES, modeVisual } from '@/game/modes'
import { useOpenMenu } from '@/layouts/DashboardLayout'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

function sessionLink(s: HostSessionSummary): string {
  if (s.status === 'completed') return `/results/${s.id}`
  if (s.status === 'created' || s.status === 'waiting') return `/lobby/${s.id}`
  return `/host/${s.id}`
}

export default function DashboardPage() {
  usePageTitle('Overview')
  const openMenu = useOpenMenu()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['host-dashboard'],
    queryFn: () => getHostDashboard(50),
    refetchInterval: 20_000,
  })

  // Bento: the headline number large and in brand purple, the rest around it.
  const stats = [
    { label: 'Games hosted', value: data?.stats.sessions, icon: Gamepad2, tone: 'text-white', span: 'col-span-2 lg:row-span-2', feature: true },
    { label: 'Live now', value: data?.stats.live, icon: Radio, tone: 'text-success', span: '', feature: false },
    { label: 'Players welcomed', value: data?.stats.players, icon: Users, tone: 'text-electric', span: '', feature: false },
    { label: 'Answers & votes', value: data?.stats.answers, icon: BarChart3, tone: 'text-electric', span: 'col-span-2', feature: false },
  ]
  const live = data?.sessions.filter((s) => s.status !== 'completed') ?? []
  const history = data?.sessions.filter((s) => s.status === 'completed') ?? []

  return (
    <>
      <DashboardHeader
        title="Overview"
        subtitle="Your games, players and highlights at a glance."
        onOpenMenu={openMenu}
        actions={
          <Button asChild>
            <Link to="/games">
              <Gamepad2 className="size-4" /> New game
            </Link>
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Statistics">
        {stats.map(({ label, value, icon: Icon, tone, span, feature }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            className={cn(
              'flex flex-col gap-3 rounded-3xl p-5',
              feature ? 'justify-between bg-lingotran-700 text-white md:p-6' : 'bento-card',
              span,
            )}
          >
            <span
              className={cn(
                'grid size-11 place-items-center rounded-2xl',
                feature ? 'bg-white/15' : 'bg-primary/10 dark:bg-primary/20',
              )}
            >
              <Icon className={cn('size-6', tone)} />
            </span>
            <div className="flex flex-col gap-1">
              {isLoading ? (
                <Skeleton className={cn('h-9 w-16', feature && 'h-14 bg-white/20')} />
              ) : (
                <span className={cn('font-black tabular-nums', feature ? 'text-5xl md:text-7xl' : 'text-3xl md:text-4xl')}>
                  {(value ?? 0).toLocaleString()}
                </span>
              )}
              <span className={cn('text-sm', feature ? 'font-semibold text-white/85 md:text-base' : 'text-muted-foreground')}>{label}</span>
            </div>
          </motion.div>
        ))}
      </section>

      {error && <ErrorPanel message={error.message} onRetry={() => void refetch()} />}

      {live.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping-few rounded-full bg-success opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-success" />
            </span>
            Open games
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {live.map((s) => (
              <SessionRow key={s.id} s={s} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Quick start</h2>
          <Link to="/games" className="flex items-center gap-1 text-sm font-semibold text-electric hover:underline">
            All modes <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {BUILT_IN_MODES.slice(0, 3).map((m, i) => (
            <GameCard key={m.id} mode={m} index={i} to={`/games/${m.id}`} />
          ))}
        </div>
      </section>

      {/* Bento: recent sessions (wide) beside the content shortcut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="bento-card flex flex-col gap-3 rounded-3xl p-4 md:p-5 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Trophy className="size-5 text-electric" /> Session history
          </h2>
          {isLoading ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 rounded-2xl" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <EmptyState
              className="border-0 py-8 shadow-none"
              icon={PartyPopper}
              title="No finished games yet"
              description="Host your first game — results, winners and stats will appear here."
              action={
                <Button asChild>
                  <Link to="/games">Host a game</Link>
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-1">
              {history.map((s) => (
                <SessionRow key={s.id} s={s} flat />
              ))}
            </div>
          )}
        </section>

        <section className="bento-card flex flex-col items-start gap-4 rounded-3xl p-6">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 dark:bg-primary/20">
            <Library className="size-6 text-electric" />
          </span>
          <div className="flex-1">
            <h3 className="font-bold">Make it yours</h3>
            <p className="text-sm text-muted-foreground">Duplicate a ready-made pack or write your own questions in Content.</p>
          </div>
          <Button asChild variant="secondary">
            <Link to="/content">Open content</Link>
          </Button>
        </section>
      </div>
    </>
  )
}

function SessionRow({ s, flat = false }: { s: HostSessionSummary; flat?: boolean }) {
  const v = modeVisual(s.mode_id)
  const Icon = v.icon
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Link
        to={sessionLink(s)}
        className={cn(
          'group flex items-center gap-4 rounded-2xl p-3 pr-4 transition-colors',
          flat ? 'hover:bg-overlay/5' : 'glass hover:border-primary/40',
        )}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-electric dark:bg-primary/20">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{s.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {s.mode_name} · {new Date(s.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
            {s.players} player{s.players === 1 ? '' : 's'}
            {s.status !== 'completed' && ` · PIN ${s.pin}`}
          </p>
        </div>
        {s.winner && (
          <span className="hidden items-center gap-2 text-sm font-semibold sm:flex" title="Winner">
            <Trophy className="size-4 text-electric" />
            <PlayerAvatar avatar={s.winner.avatar} size="xs" />
            {s.winner.nickname}
          </span>
        )}
        <SessionStatusBadge session={{ status: s.status, phase: s.phase, end_reason: s.end_reason }} />
        <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
      </Link>
    </motion.div>
  )
}
