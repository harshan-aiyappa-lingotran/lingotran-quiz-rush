import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { QuizRushMark } from '@/components/BrandLogo'
import { PageLoader } from '@/components/Feedback'
import { Skeleton } from '@/components/ui/skeleton'
import { loadCredentials } from '@/data/playerStorage'
import { cn } from '@/lib/utils'

/*
 * Skeleton loaders: page-shaped placeholders shown while a page's code or data
 * loads. Each mirrors its real page (same containers, widths and spacing), so
 * content drops into place instead of replacing a spinner. Screen readers hear
 * the label once; the shapes are hidden from them.
 */

function SkeletonScreen({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  )
}

/** A line of text. */
const Line = ({ className }: { className?: string }) => <Skeleton className={cn('h-4 rounded-full', className)} />

/** A pill such as "Online" or "Live". */
const Pill = ({ className }: { className?: string }) => <Skeleton className={cn('h-7 w-20 rounded-full', className)} />

/** Pick the skeleton for the page being opened (the app-wide fallback while page code loads). */
export function RouteSkeleton() {
  const { pathname } = useLocation()
  const [, section = '', id = ''] = pathname.split('/')
  switch (section) {
    case 'dashboard':
    case 'games':
    case 'content':
      return <DashboardSkeleton />
    case 'host':
      return <HostGameSkeleton />
    case 'play':
      return <PhoneGameSkeleton />
    case 'lobby':
      return id && loadCredentials(id) ? <PhoneLobbySkeleton /> : <HostLobbySkeleton />
    case 'results':
    case 'leaderboard':
      return <ResultsSkeleton />
    case 'join':
      return <JoinSkeleton />
    case 'login':
      return <LoginSkeleton />
    default:
      return <PageLoader />
  }
}

/** Host dashboard: sidebar, page header and a grid of cards. */
export function DashboardSkeleton({ label = 'Loading…' }: { label?: string }) {
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh">
      <div className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4 lg:flex">
        <div className="px-2 pt-1">
          <QuizRushMark size="sm" />
        </div>
        <Skeleton className="h-11 rounded-lg" />
        <div className="flex flex-col gap-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
              <Skeleton className="size-4 rounded" />
              <Line className={cn('h-3.5', i === 2 ? 'w-28' : 'w-20')} />
            </div>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1 px-4 pt-6 md:px-8 md:pt-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
          <div className="flex items-center gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Line className="h-8 w-56 max-w-full rounded-xl" />
              <Line className="w-96 max-w-full" />
            </div>
            <Skeleton className="size-9 rounded-full" />
            <Pill className="hidden h-10 w-32 sm:block" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="glass flex flex-col gap-3 rounded-3xl p-5">
                <Skeleton className="size-11 rounded-2xl" />
                <Line className="h-5 w-2/3" />
                <Line className="w-full" />
                <Line className="w-4/5" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </SkeletonScreen>
  )
}

/** One pack card (Content and game setup). */
export function PackCardSkeleton() {
  return (
    <div className="glass flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="size-12 shrink-0 rounded-xl" />
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <Line className="w-3/5" />
          <Line className="h-3 w-2/5" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Line className="h-3.5 w-full" />
        <Line className="h-3.5 w-4/5" />
      </div>
      <div className="flex items-center justify-between">
        <Line className="h-3 w-16" />
        <Pill className="h-5 w-20" />
      </div>
    </div>
  )
}

export function PackGridSkeleton({ className, count = 4 }: { className?: string; count?: number }) {
  return (
    <SkeletonScreen label="Loading packs…" className={cn('grid gap-3', className)}>
      {Array.from({ length: count }, (_, i) => (
        <PackCardSkeleton key={i} />
      ))}
    </SkeletonScreen>
  )
}

/** The host's big screen during a game: top bar, question, answers, players panel, controls. */
export function HostGameSkeleton({ label = 'Loading the game…' }: { label?: string }) {
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh flex-col">
      <div className="flex items-center gap-3 px-4 py-3 md:px-6">
        <QuizRushMark size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Line className="h-3.5 w-32" />
          <Line className="h-3 w-44" />
        </div>
        <Pill className="hidden h-8 w-36 sm:block" />
        <Line className="w-12" />
        <Pill />
        <Pill className="w-16" />
      </div>
      <div className="mx-auto grid w-full max-w-[1500px] flex-1 grid-cols-1 gap-6 px-4 pb-44 md:px-6 xl:grid-cols-[1fr_340px] xl:pb-28">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex items-center gap-4">
            <div className="flex flex-1 flex-col gap-2">
              <Line className="w-28" />
              <Skeleton className="h-2.5 rounded-full" />
            </div>
            <Skeleton className="size-24 rounded-full" />
          </div>
          <div className="glass flex flex-col items-center gap-4 rounded-3xl px-6 py-10">
            <Line className="h-3 w-32" />
            <Line className="h-9 w-4/5 rounded-xl" />
            <Line className="h-9 w-3/5 rounded-xl" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="glass flex min-h-20 items-center gap-3 rounded-2xl px-5">
                <Skeleton className="h-9 w-12 rounded-xl" />
                <Line className={cn('h-5', i % 2 ? 'w-2/5' : 'w-1/2')} />
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <div className="glass flex flex-col gap-4 rounded-3xl p-4">
            <Line className="h-3.5 w-24" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <Line className={cn('flex-1', i % 2 && 'max-w-32')} />
                <Line className="w-6" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="bottom-safe-corner fixed inset-x-0 z-30 flex justify-center px-3 xl:bottom-3">
        <div className="glass flex items-center gap-2 rounded-2xl p-2">
          {['w-32', 'w-20', 'w-20', 'w-16'].map((w, i) => (
            <Skeleton key={i} className={cn('h-9 rounded-lg', w)} />
          ))}
        </div>
      </div>
    </SkeletonScreen>
  )
}

/** The host's lobby: PIN, QR code and settings on the left, players and Start on the right. */
export function HostLobbySkeleton({ label = 'Opening the lobby…' }: { label?: string }) {
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-8">
        <QuizRushMark size="md" />
        <div className="flex items-center gap-3">
          <Pill />
          <Pill className="w-36" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-4 md:px-8 lg:grid-cols-[minmax(0,420px)_1fr] xl:grid-cols-[minmax(0,540px)_1fr]">
        <div className="flex flex-col items-center gap-6">
          <div className="flex w-full flex-col items-center gap-3">
            <Line className="h-3.5 w-24" />
            <Line className="h-9 w-64 max-w-full rounded-xl" />
            <Line className="w-72 max-w-full" />
          </div>
          <div className="flex flex-col items-center gap-3">
            <Line className="h-3 w-20" />
            <div className="flex gap-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className={cn('h-[70px] w-[46px] rounded-2xl sm:w-[60px]', i === 3 && 'ml-3')} />
              ))}
            </div>
          </div>
          <div className="glass flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl p-4">
            <Skeleton className="size-48 rounded-xl" />
            <Line className="w-24" />
            <Pill className="h-7 w-full" />
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {['w-24', 'w-28', 'w-20', 'w-32'].map((w, i) => (
              <Pill key={i} className={cn('h-6', w)} />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <Line className="h-6 w-40" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="glass flex items-center gap-3 rounded-2xl p-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <Line className="flex-1" />
              </div>
            ))}
          </div>
          <div className="glass flex items-center gap-4 rounded-3xl p-4">
            <Line className="flex-1" />
            <Skeleton className="h-12 w-40 rounded-lg" />
          </div>
        </div>
      </div>
    </SkeletonScreen>
  )
}

/** A player's phone during a game: header with score, question and answer tiles. */
export function PhoneGameSkeleton({ label = 'Getting you back in the game…' }: { label?: string }) {
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh flex-col">
      <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Line className="w-28" />
          <Line className="h-3 w-20" />
        </div>
        <Line className="h-6 w-8" />
        <Pill />
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 pt-5">
        <div className="flex items-center justify-between">
          <Line className="w-24" />
          <Skeleton className="size-16 rounded-full" />
        </div>
        <div className="glass flex flex-col items-center gap-3 rounded-3xl px-6 py-7">
          <Line className="h-5 w-4/5" />
          <Line className="h-5 w-3/5" />
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass flex min-h-16 items-center gap-3 rounded-2xl px-4">
            <Skeleton className="h-9 w-12 rounded-xl" />
            <Line className={cn('h-4', i % 2 ? 'w-1/3' : 'w-1/2')} />
          </div>
        ))}
      </div>
    </SkeletonScreen>
  )
}

/** A player's phone in the lobby: the "You're in!" card. */
export function PhoneLobbySkeleton({ label = 'Joining the room…' }: { label?: string }) {
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh flex-col items-center gap-6 px-4 pt-6">
      <div className="flex w-full max-w-md items-center justify-between">
        <QuizRushMark size="sm" />
        <Pill />
      </div>
      <div className="glass flex w-full max-w-md flex-col items-center gap-3 rounded-[2rem] p-8">
        <Skeleton className="size-24 rounded-full" />
        <Line className="h-8 w-40 rounded-xl" />
        <Line className="h-5 w-28" />
        <Line className="w-36" />
        <Line className="mt-2 w-44" />
      </div>
    </SkeletonScreen>
  )
}

/** Final results and the public leaderboard: title, podium and standings. */
export function ResultsSkeleton({ label = 'Loading the results…' }: { label?: string }) {
  const steps = [
    { avatar: 'size-16', bar: 'h-28 md:h-36' },
    { avatar: 'size-24', bar: 'h-40 md:h-52' },
    { avatar: 'size-16', bar: 'h-20 md:h-28' },
  ]
  return (
    <SkeletonScreen label={label} className="flex min-h-dvh flex-col gap-10 px-4 pt-6 md:px-10">
      <div className="flex items-center justify-between gap-3">
        <QuizRushMark size="sm" />
        <Line className="w-24" />
      </div>
      <div className="flex flex-col items-center gap-3">
        <Line className="h-3.5 w-32" />
        <Line className="h-10 w-64 max-w-full rounded-xl" />
      </div>
      <div className="flex items-end justify-center gap-2 md:gap-4">
        {steps.map((s, i) => (
          <div key={i} className="flex w-24 flex-col items-center gap-2 md:w-40">
            <Skeleton className={cn('rounded-full', s.avatar)} />
            <Line className="w-16" />
            <Skeleton className={cn('mt-1 w-full rounded-t-2xl rounded-b-none', s.bar)} />
          </div>
        ))}
      </div>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="glass flex items-center gap-3 rounded-2xl p-3">
            <Line className="w-6" />
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <Line className="flex-1" />
            <Line className="w-10" />
          </div>
        ))}
      </div>
    </SkeletonScreen>
  )
}

/** The phone join page: the PIN card. */
export function JoinSkeleton() {
  return (
    <SkeletonScreen label="Loading…" className="flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 md:px-8">
        <QuizRushMark size="sm" />
        <Skeleton className="size-9 rounded-full" />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="glass flex w-full max-w-md flex-col items-center gap-4 rounded-[2rem] p-6 md:p-8">
          <Skeleton className="size-14 rounded-2xl" />
          <Line className="h-7 w-48 rounded-xl" />
          <Line className="w-56" />
          <Skeleton className="mt-2 h-16 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      </div>
    </SkeletonScreen>
  )
}

/** Sign in: the brand panel (wide screens) and the form card. */
export function LoginSkeleton() {
  return (
    <SkeletonScreen label="Loading…" className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
      <div className="hidden bg-lingotran-700 lg:block" />
      <div className="flex items-center justify-center p-6">
        <div className="glass flex w-full max-w-md flex-col gap-4 rounded-3xl p-6 md:p-8">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Line className="mt-2 h-7 w-40 rounded-xl" />
          <Line className="w-64 max-w-full" />
          {[0, 1].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Line className="h-3.5 w-16" />
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          ))}
          <Skeleton className="mt-2 h-11 w-full rounded-lg" />
        </div>
      </div>
    </SkeletonScreen>
  )
}
