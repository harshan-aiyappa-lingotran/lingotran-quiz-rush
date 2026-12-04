import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrandLogo, PoweredByLingotran } from '@/components/BrandLogo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'

export function PublicHeader({ minimal = false }: { minimal?: boolean }) {
  const { user } = useAuth()
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
      <BrandLogo />
      {!minimal && (
        <nav className="flex items-center gap-2">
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
        </nav>
      )}
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row md:px-8">
      <p>© {new Date().getFullYear()} Lingotran · QuizRush — Break the Ice. Spark Connections. Have Fun.</p>
      <PoweredByLingotran />
    </footer>
  )
}

export function PublicLayout({ children, minimal, className }: { children: ReactNode; minimal?: boolean; className?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader minimal={minimal} />
      <main className={cn('relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 md:px-8', className)}>{children}</main>
      <PublicFooter />
    </div>
  )
}
