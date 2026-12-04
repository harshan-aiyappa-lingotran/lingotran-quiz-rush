import { motion } from 'framer-motion'
import { ExternalLink, Gamepad2, LayoutDashboard, Library, LogOut, Plus } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { signOut } from '@/data/auth'
import { cn } from '@/lib/utils'
import { BrandLogo, LingotranBadge } from './BrandLogo'

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/games', label: 'Game modes', icon: Gamepad2 },
  { to: '/content', label: 'Content & packs', icon: Library },
]

export function AppSidebar({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const navigate = useNavigate()
  return (
    <aside className={cn('flex h-full w-64 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4', className)}>
      <div className="px-2 pt-1">
        <BrandLogo to="/dashboard" size="sm" />
      </div>
      <Button
        className="h-11"
        onClick={() => {
          onNavigate?.()
          navigate('/games')
        }}
      >
        <Plus className="size-4" /> Host a game
      </Button>
      <nav className="flex flex-col gap-1" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                isActive ? 'text-foreground' : 'text-muted-foreground hover:bg-overlay/5 hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 rounded-xl bg-sidebar-accent ring-1 ring-overlay/10"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <Icon className={cn('relative size-4', isActive && 'text-electric')} />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-3">
        <a
          href="https://lingotran.com"
          target="_blank"
          rel="noreferrer"
          className="glass group flex items-center gap-3 rounded-2xl p-3 transition-transform hover:-translate-y-0.5"
        >
          <LingotranBadge className="size-10 shrink-0" />
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-bold">Lingotran QuizRush</p>
            <p className="text-muted-foreground">A Lingotran product</p>
          </div>
          <ExternalLink className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden />
        </a>
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground"
          onClick={() => {
            // Leave the signed-in pages first; otherwise their route guard sends the host to /login.
            navigate('/', { replace: true })
            void signOut()
          }}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
      </div>
    </aside>
  )
}
