import { useQuery } from '@tanstack/react-query'
import { DashboardHeader } from '@/components/DashboardHeader'
import { GameCard } from '@/components/GameCard'
import { listGameModes } from '@/data/catalog'
import { BUILT_IN_MODES } from '@/game/modes'
import { useOpenMenu } from '@/layouts/DashboardLayout'

export default function GamesPage() {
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
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {featured.map((m, i) => (
            <GameCard key={m.id} mode={m} index={i} to={`/games/${m.id}`} />
          ))}
        </div>
      </section>
      {more.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-bold tracking-[0.2em] text-muted-foreground uppercase">More ways to play</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {more.map((m, i) => (
              <GameCard key={m.id} mode={m} index={i} to={`/games/${m.id}`} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
