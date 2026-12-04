import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrandLogo, PoweredByLingotran, QuizRushMark } from '@/components/BrandLogo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'

const YEAR = new Date().getFullYear()

export function PublicHeader({ minimal = false }: { minimal?: boolean }) {
  const { user } = useAuth()
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-4 md:px-8">
      {/* Lingotran | QuizRush lockup — compact on phones */}
      <BrandLogo size="sm" className="sm:hidden" />
      <BrandLogo className="hidden sm:inline-flex" />
      <nav className="flex items-center gap-1.5 sm:gap-2">
        {!minimal && (
          <>
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link to="/join">Join a game</Link>
            </Button>
            {user ? (
              <Button asChild className="bg-brand-gradient text-white">
                <Link to="/dashboard">Dashboard</Link>
              </Button>
            ) : (
              <Button asChild variant="secondary">
                <Link to="/login">Host sign in</Link>
              </Button>
            )}
          </>
        )}
        <ThemeToggle />
      </nav>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="mx-auto w-full max-w-7xl px-4 pt-10 pb-8 md:px-8">
      <div className="flex flex-col items-center justify-between gap-5 border-t border-border pt-6 sm:flex-row">
        <div className="flex flex-col items-center gap-1.5 sm:items-start">
          <QuizRushMark size="sm" />
          <p className="text-xs text-muted-foreground">Break the Ice. Spark Connections. Have Fun.</p>
        </div>
        <div className="flex flex-col items-center gap-1.5 sm:items-end">
          <PoweredByLingotran />
          <p className="text-xs text-muted-foreground">© {YEAR} Lingotran. QuizRush is a Lingotran product.</p>
        </div>
      </div>
    </footer>
  )
}

export function PublicLayout({ children, minimal, className }: { children: ReactNode; minimal?: boolean; className?: string }) {
  return (
    // overflow-x-clip: decorative blobs may bleed past the edge without causing sideways scroll
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <PublicHeader minimal={minimal} />
      <main className={cn('relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 md:px-8', className)}>{children}</main>
      <PublicFooter />
    </div>
  )
}
