import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Menu } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ThemeToggle'
import { getProfile } from '@/data/auth'
import { useAuth } from '@/hooks/useAuth'

export function DashboardHeader({
  title,
  subtitle,
  actions,
  onOpenMenu,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  onOpenMenu?: () => void
}) {
  const { user } = useAuth()
  const { data: profile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => getProfile(user!.id),
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  })
  const name = profile?.display_name ?? user?.email?.split('@')[0] ?? 'Host'
  return (
    <header className="flex flex-wrap items-center gap-4">
      {onOpenMenu && (
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      )}
      <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="min-w-0 flex-1">
        <h1 className="text-2xl font-black md:text-3xl">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground md:text-base">{subtitle}</p>}
      </motion.div>
      <div className="flex items-center gap-3">
        {actions}
        <ThemeToggle />
        <div className="hidden items-center gap-2 rounded-full bg-overlay/5 py-1 pr-3 pl-1 sm:flex" title={user?.email ?? undefined}>
          <span className="bg-primary grid size-8 place-items-center rounded-full text-sm font-black text-primary-foreground uppercase">
            {name.slice(0, 1)}
          </span>
          <span className="max-w-32 truncate text-sm font-semibold">{name}</span>
        </div>
      </div>
    </header>
  )
}
