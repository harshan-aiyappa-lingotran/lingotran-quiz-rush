import { motion } from 'framer-motion'
import { Gamepad2, LayoutDashboard, Library, LogOut, Plus } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { signOut } from '@/data/auth'
import { cn } from '@/lib/utils'
import { BrandLogo, LingotranBadge, PoweredByLingotran } from './BrandLogo'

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
        <BrandLogo to="/dashboard" />
      </div>
      <Button
        className="bg-brand-gradient h-11 text-white shadow-lg shadow-violet/25"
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
                isActive ? 'text-foreground' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 rounded-xl bg-sidebar-accent ring-1 ring-white/10"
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
      <div className="mt-auto flex flex-col gap-4">
        <div className="glass flex items-center gap-3 rounded-2xl p-3">
          <LingotranBadge className="size-10" />
          <div className="text-xs">
            <p className="font-bold">QuizRush</p>
            <p className="text-muted-foreground">A Lingotran product</p>
          </div>
        </div>
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground"
          onClick={async () => {
            await signOut()
            navigate('/')
          }}
        >
          <LogOut className="size-4" /> Sign out
        </Button>
        <PoweredByLingotran className="px-2" />
      </div>
    </aside>
  )
}
