import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { ArrowLeft, Loader2, Package, Pencil, Rocket, Settings2 } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { PackGridSkeleton } from '@/components/Skeletons'
import { DashboardHeader } from '@/components/DashboardHeader'
import { EmptyState, ErrorPanel } from '@/components/Feedback'
import { GamePackCard } from '@/components/GamePackCard'
import { listGameModes, listPacks } from '@/data/catalog'
import { createSession } from '@/data/host'
import type { GameMode, LeaderboardVisibility, SessionSettings } from '@/data/types'
import { BUILT_IN_MODES, ENGINE_LABEL, modeVisual } from '@/game/modes'
import { useOpenMenu } from '@/layouts/DashboardLayout'
import { usePageTitle } from '@/hooks/usePageTitle'

type Draft = Pick<
  SessionSettings,
  | 'rounds'
  | 'duration_seconds'
  | 'read_seconds'
  | 'leaderboard'
  | 'teams'
  | 'speed_bonus'
  | 'allow_late_join'
  | 'shuffle'
  | 'live_results'
  | 'submission_seconds'
  | 'use_player_submissions'
  | 'discussion_seconds'
>

function defaultsFor(mode: GameMode): Draft {
  const d = mode.default_settings ?? {}
  return {
    rounds: d.rounds ?? 10,
    duration_seconds: d.duration_seconds ?? 20,
    read_seconds: d.read_seconds ?? 3,
    leaderboard: d.leaderboard ?? 'after_reveal',
    teams: d.teams ?? 0,
    speed_bonus: d.speed_bonus ?? true,
    allow_late_join: d.allow_late_join ?? true,
    shuffle: d.shuffle ?? false,
    live_results: d.live_results ?? true,
    submission_seconds: d.submission_seconds ?? 180,
    use_player_submissions: d.use_player_submissions ?? true,
    discussion_seconds: d.discussion_seconds ?? 60,
  }
}

export default function GameModePage() {
  const { mode: modeId = '' } = useParams()
  const navigate = useNavigate()
  const openMenu = useOpenMenu()
  const queryClient = useQueryClient()

  const modesQuery = useQuery({ queryKey: ['game-modes'], queryFn: listGameModes, placeholderData: BUILT_IN_MODES, staleTime: 600_000 })
  const mode = modesQuery.data?.find((m) => m.id === modeId)
  usePageTitle(mode ? `Set up ${mode.name}` : 'Set up a game')
  const packsQuery = useQuery({ queryKey: ['packs', modeId], queryFn: () => listPacks(modeId), enabled: Boolean(mode) })

  // "Host with this pack" links here with ?pack=<id>; otherwise the first pack is preselected.
  const requestedPackId = useSearchParams()[0].get('pack')
  const [chosenPackId, setPackId] = useState<string | null>(null)
  const packs = packsQuery.data
  const packId = chosenPackId ?? (packs?.find((p) => p.id === requestedPackId) ?? packs?.[0])?.id ?? null
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)

  useEffect(() => {
    if (mode && !draft) setDraft(defaultsFor(mode))
  }, [mode, draft])

  const selectedPack = useMemo(() => packs?.find((p) => p.id === packId), [packs, packId])
  const v = modeVisual(modeId)
  const Icon = v.icon
  const isLie = mode?.engine === 'lie'
  const isPoll = mode?.engine === 'poll'
  const maxRounds = isLie ? 30 : Math.max(1, Math.min(30, selectedPack?.question_count ?? 30))

  const create = useMutation({
    mutationFn: () =>
      createSession({
        modeId,
        packId: packId!,
        title: title.trim() || undefined,
        settings: draft ? { ...draft, rounds: Math.min(draft.rounds, maxRounds) } : {},
      }),
    onSuccess: ({ session_id, pin }) => {
      void queryClient.invalidateQueries({ queryKey: ['host-dashboard'] })
      toast.success(`Game created — PIN ${pin}`)
      navigate(`/lobby/${session_id}`)
    },
    onError: (err) => toast.error(err.message),
  })

  if (modesQuery.data && !mode && !modesQuery.isPlaceholderData) {
    return <ErrorPanel title="Unknown game mode" message="That game mode does not exist." />
  }
  if (!mode || !draft) return <Skeleton className="h-64 rounded-3xl" />

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d))

  return (
    <>
      <DashboardHeader
        title={mode.name}
        subtitle={mode.tagline}
        onOpenMenu={openMenu}
        actions={
          <Button asChild variant="ghost">
            <Link to="/games">
              <ArrowLeft className="size-4" /> All modes
            </Link>
          </Button>
        }
      />

      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bento-card relative overflow-hidden rounded-3xl"
      >
        <div className="relative grid grid-cols-1 gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:items-center md:p-8">
          <motion.span
            className="grid size-20 place-items-center rounded-3xl bg-primary text-primary-foreground"
            animate={{ rotate: [0, -6, 6, 0] }}
            transition={settle(4)}
          >
            <Icon className="size-10" />
          </motion.span>
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">{ENGINE_LABEL[mode.engine]}</p>
            <p className="mt-1 text-muted-foreground">{mode.description}</p>
            <ol className="mt-4 flex flex-col gap-1.5 text-sm">
              {v.howToPlay.map((step, i) => (
                <li key={step} className="flex gap-2">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-overlay/10 text-xs font-bold">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
          <motion.span
            className="hidden size-28 shrink-0 place-items-center rounded-[2rem] bg-primary/12 text-electric ring-1 ring-primary/25 md:grid dark:bg-primary/20"
            animate={{ rotate: [0, -6, 6, 0], y: [0, -6, 0] }}
            transition={settle(4, { ease: 'easeInOut' })}
            aria-hidden
          >
            <v.icon className="size-14" />
          </motion.span>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Packs */}
        <section className="flex flex-col gap-4" aria-labelledby="packs-heading">
          <div className="flex items-center justify-between">
            <h2 id="packs-heading" className="text-lg font-bold">
              1 · Choose a game pack
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/content?mode=${modeId}`}>
                <Pencil className="size-4" /> Manage packs
              </Link>
            </Button>
          </div>
          {packsQuery.isLoading ? (
            <PackGridSkeleton className="grid-cols-1 sm:grid-cols-2" />
          ) : packsQuery.error ? (
            <ErrorPanel message={packsQuery.error.message} onRetry={() => void packsQuery.refetch()} />
          ) : !packsQuery.data?.length ? (
            <EmptyState icon={Package} title="No packs for this mode yet" description="Create one in Content." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {packsQuery.data.map((p, i) => (
                <GamePackCard key={p.id} pack={p} index={i} selected={p.id === packId} onSelect={() => setPackId(p.id)} />
              ))}
            </div>
          )}
        </section>

        {/* Settings */}
        <section className="glass flex h-fit flex-col gap-5 rounded-3xl p-5" aria-labelledby="settings-heading">
          <h2 id="settings-heading" className="flex items-center gap-2 text-lg font-bold">
            <Settings2 className="size-5 text-electric" /> 2 · Configure
          </h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Game title</Label>
            <Input
              id="title"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={selectedPack?.title ?? 'My game'}
            />
          </div>

          {isLie ? (
            <>
              <ToggleRow
                label="Players write their own statements"
                hint="Off = use the ready-made pack statements"
                checked={draft.use_player_submissions}
                onChange={(v) => set('use_player_submissions', v)}
              />
              {draft.use_player_submissions && (
                <SliderRow
                  label="Writing time"
                  value={draft.submission_seconds}
                  min={60}
                  max={600}
                  step={30}
                  format={(s) => `${Math.floor(s / 60)}m ${s % 60 ? `${s % 60}s` : ''}`}
                  spoken={(s) => `${Math.floor(s / 60)} minutes${s % 60 ? ` ${s % 60} seconds` : ''}`}
                  onChange={(v) => set('submission_seconds', v)}
                />
              )}
            </>
          ) : null}
          {(!isLie || !draft.use_player_submissions) && (
            <SliderRow
              label="Number of questions"
              value={Math.min(draft.rounds, maxRounds)}
              min={1}
              max={maxRounds}
              step={1}
              format={(n) => `${n}`}
              spoken={(n) => `${n} question${n === 1 ? '' : 's'}`}
              onChange={(v) => set('rounds', v)}
            />
          )}
          <SliderRow
            label="Time per question"
            value={draft.duration_seconds}
            min={5}
            max={120}
            step={5}
            format={(s) => `${s}s`}
            spoken={(s) => `${s} seconds`}
            onChange={(v) => set('duration_seconds', v)}
          />
          <SliderRow
            label="Get-ready time"
            value={draft.read_seconds}
            min={0}
            max={10}
            step={1}
            format={(s) => (s ? `${s}s` : 'Off')}
            spoken={(s) => (s ? `${s} seconds` : 'Off')}
            onChange={(v) => set('read_seconds', v)}
          />

          <div className="flex flex-col gap-2">
            <Label htmlFor="leaderboard">Leaderboard</Label>
            <Select value={draft.leaderboard} onValueChange={(v) => set('leaderboard', v as LeaderboardVisibility)}>
              <SelectTrigger id="leaderboard" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="always">Always visible</SelectItem>
                <SelectItem value="after_reveal">After each reveal</SelectItem>
                <SelectItem value="end">Only at the end</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="teams">Teams</Label>
            <Select value={String(draft.teams)} onValueChange={(v) => set('teams', Number(v))}>
              <SelectTrigger id="teams" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Individual play</SelectItem>
                <SelectItem value="2">2 teams</SelectItem>
                <SelectItem value="3">3 teams</SelectItem>
                <SelectItem value="4">4 teams</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(mode.engine === 'quiz' || mode.engine === 'guess') && (
            <ToggleRow label="Speed bonus" hint="Faster correct answers earn up to +50" checked={draft.speed_bonus} onChange={(v) => set('speed_bonus', v)} />
          )}
          {isPoll && (
            <ToggleRow label="Live vote bars" hint="Show the split while voting" checked={draft.live_results} onChange={(v) => set('live_results', v)} />
          )}
          {!isLie && <ToggleRow label="Shuffle questions" checked={draft.shuffle} onChange={(v) => set('shuffle', v)} />}
          <ToggleRow label="Allow late joiners" checked={draft.allow_late_join} onChange={(v) => set('allow_late_join', v)} />

          {/*
            On wide screens the button bar sticks to the bottom of the screen while the panel is in
            view, so "Create" is never below the fold. Its padding keeps the button above the
            Netlify badge in the corner.
          */}
          <div className="-mx-5 -mb-5 rounded-b-3xl bg-[var(--panel-bg)] px-5 pt-1 pb-5 xl:sticky xl:bottom-0 xl:z-10 xl:border-t xl:border-border xl:pt-4 xl:pb-[calc(env(safe-area-inset-bottom,0px)+5rem)]">
            <Button
              size="lg"
              disabled={!packId || create.isPending}
              onClick={() => create.mutate()}
              className="h-13 w-full text-base"
            >
              {create.isPending ? <Loader2 className="size-5 animate-spin" /> : <Rocket className="size-5" />}
              Create game & open lobby
            </Button>
          </div>
        </section>
      </div>
    </>
  )
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  format,
  spoken,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (n: number) => string
  /** What a screen reader says for the value, e.g. "120 seconds". */
  spoken: (n: number) => string
  onChange: (n: number) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <motion.span key={value} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="text-sm font-black tabular-nums">
          {format(value)}
        </motion.span>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0] ?? value)} aria-label={label} aria-valuetext={spoken(value)} />
    </div>
  )
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
