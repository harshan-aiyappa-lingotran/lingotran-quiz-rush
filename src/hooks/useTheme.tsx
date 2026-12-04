import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

/** Keep in sync with the inline script in index.html. */
export const THEME_STORAGE_KEY = 'quizrush:theme'
const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#faf8ff', dark: '#120c2a' }

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
  } catch {
    return 'system'
  }
}

function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

type ThemeContextValue = {
  /** What the user picked (may be "system"). */
  preference: ThemePreference
  /** What is actually shown. */
  theme: ResolvedTheme
  /** Change theme; `origin` (viewport px) is where the circular reveal starts. */
  setPreference: (next: ThemePreference, origin?: { x: number; y: number }) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>(readPreference)
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches)
  const theme: ResolvedTheme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  useEffect(() => {
    const mq = darkQuery()
    const onChange = () => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => applyTheme(theme), [theme])

  const setPreference = useCallback((next: ThemePreference, origin?: { x: number; y: number }) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      /* private mode — theme still applies for this visit */
    }
    const nextTheme: ResolvedTheme = next === 'system' ? (darkQuery().matches ? 'dark' : 'light') : next
    const current: ResolvedTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const doc = document as Document & { startViewTransition?: (update: () => void) => { ready: Promise<void> } }

    if (!doc.startViewTransition || reduceMotion || nextTheme === current) {
      setPref(next)
      return
    }
    // Motion: the new theme grows as a circle from the toggle.
    const x = origin?.x ?? window.innerWidth - 48
    const y = origin?.y ?? 48
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    const transition = doc.startViewTransition(() => {
      flushSync(() => setPref(next))
      applyTheme(nextTheme)
    })
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
        )
      })
      .catch(() => {})
  }, [])

  const value = useMemo(() => ({ preference, theme, setPreference }), [preference, theme, setPreference])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>')
  return ctx
}
