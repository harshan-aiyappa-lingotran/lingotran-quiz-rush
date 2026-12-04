import { createContext, startTransition, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/data/supabase'

interface AuthContextValue {
  user: User | null
  session: Session | null
  loading: boolean
}

const AuthContext = createContext<AuthContextValue>({ user: null, session: null, loading: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  // True once the first session check is on screen.
  const settled = useRef(false)
  useEffect(() => {
    if (!loading) settled.current = true
  }, [loading])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let mounted = true
    const apply = (next: Session | null) => {
      const update = () => {
        setSession(next)
        setLoading(false)
      }
      if (settled.current) return update()
      // First check on page load: run it as a transition. If the page's code is still
      // loading, React keeps "Checking your session…" up rather than swapping in the
      // Suspense fallback, which it then holds for at least 300 ms
      // (FALLBACK_THROTTLE_MS). That added ~0.3 s to every host page load.
      startTransition(update)
    }
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) apply(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => apply(next))
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo(() => ({ user: session?.user ?? null, session, loading }), [session, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
