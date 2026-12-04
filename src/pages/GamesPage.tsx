import { useQuery } from '@tanstack/react-query'
import { DashboardHeader } from '@/components/DashboardHeader'
import { GameCard } from '@/components/GameCard'
import { listGameModes } from '@/data/catalog'
import { BUILT_IN_MODES } from '@/game/modes'
import { useOpenMenu } from '@/layouts/DashboardLayout'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Bento spans for the crowd favourites (index → classes). */
const FAVOURITE_SPANS = ['sm:col-span-2 lg:col-span-2 lg:row-span-2', 'lg:col-span-2', '', 'sm:col-span-2 lg:col-span-1']

export default function GamesPage() {
  usePageTitle('Game modes')
  const openMenu = useOpenMenu()
  const { data: modes = BUILT_IN_MODES } = useQuery({
    queryKey: ['game-modes'],
    queryFn: listGameModes,
    placeholderData: BUILT_IN_MODES,
    staleTime: 10 * 60_000,
  })
  const featured = modes.filter((m) => m.priority === 1)
  const more = modes.filter((m) => m.priority !== 1)

  return (
    <>
      <DashboardHeader title="Game modes" subtitle="Pick a game to set up a new session." onOpenMenu={openMenu} />
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-bold tracking-[0.2em] text-muted-foreground uppercase">Crowd favourites</h2>
        {/* Bento: the top pick large, the rest around it */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((m, i) => (
            <GameCard
              key={m.id}
              mode={m}
              index={i}
              to={`/games/${m.id}`}
              featured={i === 0}
              className={FAVOURITE_SPANS[i] ?? ''}
            />
          ))}
        </div>
      </section>
      {more.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-bold tracking-[0.2em] text-muted-foreground uppercase">More ways to play</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {more.map((m, i) => (
              <GameCard key={m.id} mode={m} index={i} to={`/games/${m.id}`} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
