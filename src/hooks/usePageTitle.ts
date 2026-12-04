import { useEffect } from 'react'

const SITE = 'Lingotran QuizRush'
const HOME = `${SITE} · Break the Ice. Spark Connections. Have Fun.`

/**
 * Names the browser tab after the page (WCAG 2.4.2), e.g. "Join a game · Lingotran QuizRush".
 * Call it once per screen, in the component that knows the most specific title.
 */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE}` : HOME
  }, [title])
}
