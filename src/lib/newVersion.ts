import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'

/**
 * A tab opened before a deploy keeps running the old code until it reloads.
 * When the tab comes back into view or changes page, compare this build with
 * the deployed /version.json and offer a refresh. Players and hosts keep their
 * place: seats and sign-ins survive a reload.
 *
 * At most one small request per tab every 10 minutes (Netlify counts requests).
 */
const MIN_GAP_MS = 10 * 60_000
let lastCheck = Date.now() // a freshly loaded tab is up to date
let announced = false

async function checkForNewBuild(): Promise<void> {
  if (announced || !import.meta.env.PROD || Date.now() - lastCheck < MIN_GAP_MS) return
  lastCheck = Date.now()
  try {
    const res = await fetch('/version.json', { cache: 'no-store' })
    if (!res.ok) return
    const { build } = (await res.json()) as { build?: unknown }
    if (typeof build !== 'string' || build === __BUILD_ID__) return
    announced = true
    toast('QuizRush has been updated', {
      id: 'new-version',
      description: 'Refresh to load the new version. You keep your place in the game.',
      duration: Infinity,
      action: { label: 'Refresh', onClick: () => window.location.reload() },
    })
  } catch {
    /* offline, or an older deploy without version.json: try again later */
  }
}

export function useNewVersionCheck(): void {
  const { pathname } = useLocation()
  useEffect(() => {
    void checkForNewBuild()
  }, [pathname])
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkForNewBuild()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
}
