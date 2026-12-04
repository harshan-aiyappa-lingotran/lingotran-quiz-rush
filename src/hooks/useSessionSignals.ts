import { useEffect } from 'react'
import { isSupabaseConfigured, supabase } from '@/data/supabase'

/**
 * Lightweight subscription for read-only screens (leaderboard / results):
 * calls `onSignal` whenever the session broadcasts a state change.
 */
export function useSessionSignals(sessionId: string, onSignal: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled || !isSupabaseConfigured || !sessionId) return
    let timer: number | undefined
    const fire = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(onSignal, 150 + Math.random() * 600)
    }
    const channel = supabase
      .channel(`quizrush:${sessionId}`, { config: { private: false } })
      .on('broadcast', { event: 'state' }, fire)
      .on('broadcast', { event: 'players' }, fire)
      .subscribe()
    return () => {
      window.clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [sessionId, onSignal, enabled])
}
