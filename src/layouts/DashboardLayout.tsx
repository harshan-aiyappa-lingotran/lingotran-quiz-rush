import { createContext, useContext, useState } from 'react'
import { motion } from 'framer-motion'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { AppSidebar } from '@/components/AppSidebar'
import { DashboardSkeleton } from '@/components/Skeletons'
import { useAuth } from '@/hooks/useAuth'
import { SCREEN_IN } from '@/lib/motion'

const MenuContext = createContext<() => void>(() => {})
// eslint-disable-next-line react-refresh/only-export-components
export const useOpenMenu = () => useContext(MenuContext)

/** Route guard: hosts must be signed in. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <DashboardSkeleton label="Checking your session…" />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return <>{children}</>
}

export function DashboardLayout() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  return (
    <RequireAuth>
      <MenuContext.Provider value={() => setOpen(true)}>
        <div className="flex min-h-dvh">
          <AppSidebar className="sticky top-0 hidden h-dvh lg:flex" />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="left" className="w-64 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <AppSidebar onNavigate={() => setOpen(false)} className="w-full border-0" />
            </SheetContent>
          </Sheet>
          <main className="pb-safe-corner min-w-0 flex-1 px-4 pt-6 md:px-8 md:pt-8">
            {/*
              Enter-only page change. An exit animation (AnimatePresence mode="wait") made the old
              wrapper render the NEW route while fading out, so each page mounted twice, and a
              sidebar click could leave the page stuck at opacity 0.
            */}
            <motion.div key={location.pathname} {...SCREEN_IN} className="mx-auto flex max-w-7xl flex-col gap-8">
              <Outlet />
            </motion.div>
          </main>
        </div>
      </MenuContext.Provider>
    </RequireAuth>
  )
}
