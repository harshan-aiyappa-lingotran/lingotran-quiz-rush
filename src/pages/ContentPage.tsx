import { useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Layers, MousePointerClick, Package, Plus, Sparkles, Wrench } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DashboardHeader } from '@/components/DashboardHeader'
import { EmptyState, ErrorPanel } from '@/components/Feedback'
import { GameModeSelector } from '@/components/GameModeSelector'
import { GamePackCard } from '@/components/GamePackCard'
import { PackDetail } from '@/components/content/PackDetail'
import { PackDialog } from '@/components/content/PackDialog'
import { listGameModes, listPacks } from '@/data/catalog'
import type { GamePack } from '@/data/types'
import { BUILT_IN_MODES } from '@/game/modes'
import { useAuth } from '@/hooks/useAuth'
import { useOpenMenu } from '@/layouts/DashboardLayout'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

/**
 * Content management: browse ready-made packs, create and edit your own packs
 * and questions for every game mode. URL state: ?mode=<modeId>&pack=<packId>.
 */
export default function ContentPage() {
  usePageTitle('Content & packs')
  const openMenu = useOpenMenu()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const modeFilter = params.get('mode')
  const selectedId = params.get('pack')
  const [packDialog, setPackDialog] = useState<{ open: boolean; pack: GamePack | null }>({ open: false, pack: null })

  const { data: modes = BUILT_IN_MODES } = useQuery({
    queryKey: ['game-modes'],
    queryFn: listGameModes,
    placeholderData: BUILT_IN_MODES,
    staleTime: 10 * 60_000,
  })

  const packsQuery = useQuery({
    queryKey: ['packs', modeFilter ?? 'all'],
    queryFn: () => listPacks(modeFilter ?? undefined),
  })
  const packs = useMemo(() => packsQuery.data ?? [], [packsQuery.data])

  // The selected pack may belong to another mode than the current filter (e.g. deep link).
  const selectedFromList = packs.find((p) => p.id === selectedId)
  const selectedQuery = useQuery({
    queryKey: ['packs', 'one', selectedId],
    queryFn: async () => (await listPacks()).find((p) => p.id === selectedId) ?? null,
    enabled: Boolean(selectedId) && !selectedFromList && !packsQuery.isLoading,
  })
  const selected = selectedFromList ?? selectedQuery.data ?? null

  const myPacks = packs.filter((p) => p.owner_id !== null && p.owner_id === user?.id)
  const builtIn = packs.filter((p) => p.owner_id === null)

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }

  const selectedMode = modes.find((m) => m.id === selected?.mode_id)

  return (
    <>
      <DashboardHeader
        title="Content & packs"
        subtitle="Ready-made packs to play instantly — or craft your own questions for any game mode."
        onOpenMenu={openMenu}
        actions={
          <Button onClick={() => setPackDialog({ open: true, pack: null })} disabled={!user}>
            <Plus className="size-4" /> New pack
          </Button>
        }
      />

      <div className="flex items-center gap-2 overflow-hidden">
        <button
          type="button"
          onClick={() => update({ mode: null })}
          aria-pressed={!modeFilter}
          className={cn(
            'flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
            !modeFilter ? 'bg-foreground text-background' : 'bg-overlay/5 text-muted-foreground hover:bg-overlay/10 hover:text-foreground',
          )}
        >
          <Layers className="size-4" /> All
        </button>
        <GameModeSelector modes={modes} value={modeFilter} onChange={(id) => update({ mode: id })} className="min-w-0 flex-1" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Pack library */}
        <div className={cn('flex flex-col gap-6', selected && 'hidden xl:flex')}>
          {packsQuery.error ? (
            <ErrorPanel message={packsQuery.error.message} onRetry={() => void packsQuery.refetch()} />
          ) : packsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-36 rounded-2xl" />
              ))}
            </div>
          ) : (
            <>
              <PackSection
                title="My packs"
                packs={myPacks}
                selectedId={selected?.id ?? null}
                onSelect={(id) => update({ pack: id })}
                empty={
                  <EmptyState
                    icon={Wrench}
                    title="No packs of your own yet"
                    description="Create a pack, or duplicate a ready-made one and make it yours."
                    action={
                      <Button onClick={() => setPackDialog({ open: true, pack: null })} disabled={!user}>
                        <Plus className="size-4" /> Create a pack
                      </Button>
                    }
                    className="py-8"
                  />
                }
              />
              <PackSection
                title="Ready-made"
                icon={<Sparkles className="size-4 text-electric" />}
                packs={builtIn}
                selectedId={selected?.id ?? null}
                onSelect={(id) => update({ pack: id })}
                empty={<EmptyState icon={Package} title="No ready-made packs for this mode" className="py-8" />}
              />
            </>
          )}
        </div>

        {/* Selected pack */}
        <div className={cn(!selected && 'hidden xl:block')}>
          <AnimatePresence mode="wait">
            {selected ? (
              <PackDetail
                key={selected.id}
                pack={selected}
                mode={selectedMode}
                ownerId={user?.id}
                onEditDetails={() => setPackDialog({ open: true, pack: selected })}
                onDuplicated={(id) => update({ pack: id })}
                onDeleted={() => update({ pack: null })}
                onBack={() => update({ pack: null })}
              />
            ) : selectedId && selectedQuery.isLoading ? (
              <Skeleton className="h-80 rounded-3xl" />
            ) : (
              <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <EmptyState
                  icon={MousePointerClick}
                  title={selectedId ? 'Pack not found' : 'Pick a pack'}
                  description={
                    selectedId
                      ? 'It may have been deleted, or it belongs to another host.'
                      : 'Select a pack to see its questions. Ready-made packs can be duplicated and customised.'
                  }
                  className="xl:sticky xl:top-8"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {user && (
        <PackDialog
          open={packDialog.open}
          onOpenChange={(open) => setPackDialog((s) => ({ ...s, open }))}
          modes={modes}
          ownerId={user.id}
          pack={packDialog.pack}
          defaultModeId={modeFilter ?? selected?.mode_id ?? null}
          onSaved={(id) => update({ pack: id })}
        />
      )}
    </>
  )
}

function PackSection({
  title,
  icon,
  packs,
  selectedId,
  onSelect,
  empty,
}: {
  title: string
  icon?: ReactNode
  packs: GamePack[]
  selectedId: string | null
  onSelect: (id: string) => void
  empty: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="flex items-center gap-2 text-sm font-bold tracking-[0.2em] text-muted-foreground uppercase">
        {icon}
        {title}
        <span className="rounded-full bg-overlay/10 px-2 text-xs tracking-normal tabular-nums">{packs.length}</span>
      </h2>
      {packs.length === 0 ? (
        empty
      ) : (
        <motion.div layout className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
          <AnimatePresence initial={false}>
            {packs.map((p, i) => (
              <motion.div key={p.id} layout exit={{ opacity: 0, scale: 0.95 }}>
                <GamePackCard pack={p} index={i} selected={p.id === selectedId} onSelect={() => onSelect(p.id)} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </section>
  )
}
