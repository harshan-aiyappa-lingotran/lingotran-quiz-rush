import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { serverNow } from '@/data/clock'
import { QuizRushError } from '@/data/errors'
import { getHostState } from '@/data/host'
import { getPlayerState } from '@/data/player'
import { isSupabaseConfigured, supabase } from '@/data/supabase'
import type { GameState, PlayerCredentials } from '@/data/types'

/**
 * Live game state for the host or a player.
 *
 * Source of truth: the `get_host_state` / `get_player_state` RPCs (which also
 * apply server-clock transitions). Realtime is only used to know *when* to
 * refetch, plus cheap counter updates; polling covers missed messages and
 * reconnects — Realtime delivery is not assumed to be exactly-once.
 */
export interface LiveGame {
  state: GameState | undefined
  error: Error | null
  isLoading: boolean
  connected: boolean
  online: Set<string>
  hostOnline: boolean
  refetch: () => void
}

const FATAL = new Set(['not_a_player', 'player_removed', 'not_session_host', 'not_configured', 'not_authenticated'])

interface ProgressPayload {
  round_id?: string
  answered?: number
  counts?: { a: number; b: number }
  submissions?: number
}

interface PresenceMeta {
  role: 'host' | 'player'
  player_id?: string
}

export function gameQueryKey(role: 'host' | 'player', sessionId: string, playerId?: string): QueryKey {
  return ['game', role, sessionId, playerId ?? null]
}

export function useLiveGame(sessionId: string, role: 'host' | 'player', creds?: PlayerCredentials | null): LiveGame {
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => gameQueryKey(role, sessionId, creds?.playerId), [role, sessionId, creds?.playerId])
  const [connected, setConnected] = useState(false)
  const [online, setOnline] = useState<Set<string>>(() => new Set())
  const [hostOnline, setHostOnline] = useState(false)
  const enabled = isSupabaseConfigured && (role === 'host' || Boolean(creds))

  const query = useQuery({
    queryKey,
    enabled,
    queryFn: () => (role === 'host' ? getHostState(sessionId) : getPlayerState(creds!)),
    refetchInterval: (q) => {
      if (q.state.data?.session.status === 'completed') return false
      if (q.state.error instanceof QuizRushError && FATAL.has(q.state.error.code)) return false
      return connected ? 15_000 : 3_000
    },
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: (count, err) => !(err instanceof QuizRushError && FATAL.has(err.code)) && count < 3,
    staleTime: 500,
  })

  // Keep the latest state in a ref for realtime handlers.
  const stateRef = useRef<GameState | undefined>(query.data)
  stateRef.current = query.data

  // --- Realtime: broadcast signals + presence ---------------------------------
  useEffect(() => {
    if (!enabled) return
    let refetchTimer: number | undefined
    let throttled = false
    const refetchSoon = (maxJitterMs: number) => {
      window.clearTimeout(refetchTimer)
      // Players add jitter so 100 phones don't hit the database in the same ms.
      refetchTimer = window.setTimeout(
        () => void queryClient.invalidateQueries({ queryKey }),
        role === 'host' ? 80 : 80 + Math.random() * maxJitterMs,
      )
    }

    const presenceKey = role === 'host' ? 'host' : (creds?.playerId ?? 'anon')
    const channel: RealtimeChannel = supabase.channel(`quizrush:${sessionId}`, {
      config: { private: false, presence: { key: presenceKey }, broadcast: { self: false } },
    })

    channel
      .on('broadcast', { event: 'state' }, () => refetchSoon(400))
      .on('broadcast', { event: 'players' }, () => refetchSoon(1500))
      .on('broadcast', { event: 'progress' }, ({ payload }) => {
        const p = payload as ProgressPayload
        const current = stateRef.current
        queryClient.setQueryData<GameState>(queryKey, (old) => {
          if (!old) return old
          let next = old
          if (p.submissions !== undefined) {
            next = { ...next, session: { ...next.session, submission_count: p.submissions } }
          }
          if (p.round_id && next.round && next.round.id === p.round_id) {
            next = {
              ...next,
              round: {
                ...next.round,
                answered_count: Math.max(next.round.answered_count, p.answered ?? 0),
                live_counts: p.counts ?? next.round.live_counts,
              },
            }
          }
          return next
        })
        // Everyone answered → the next state read reveals the round.
        const everyoneAnswered =
          current?.round && p.round_id === current.round.id && (p.answered ?? 0) >= current.round.eligible_count
        if (everyoneAnswered) {
          refetchSoon(300)
        } else if (role === 'host' && !throttled) {
          throttled = true
          window.setTimeout(() => {
            throttled = false
            void queryClient.invalidateQueries({ queryKey })
          }, 1000)
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const presence = channel.presenceState<PresenceMeta>()
        const ids = new Set<string>()
        let host = false
        for (const [key, metas] of Object.entries(presence)) {
          if (key === 'host' || metas.some((m) => m.role === 'host')) host = true
          else ids.add(key)
        }
        setOnline(ids)
        setHostOnline(host)
      })
      .subscribe((status) => {
        const ok = status === 'SUBSCRIBED'
        setConnected(ok)
        if (ok) {
          void channel.track({ role, player_id: creds?.playerId } satisfies PresenceMeta)
          // Recover anything missed while disconnected.
          void queryClient.invalidateQueries({ queryKey })
        }
      })

    return () => {
      window.clearTimeout(refetchTimer)
      void supabase.removeChannel(channel)
    }
  }, [enabled, sessionId, role, creds?.playerId, queryClient, queryKey])

  // --- Refetch exactly at server deadlines ------------------------------------
  const data = query.data
  useEffect(() => {
    if (!data || data.session.status !== 'in_progress') return
    const moments: string[] = []
    const r = data.round
    if (r && (r.status === 'active' || r.status === 'voting')) {
      if (r.opens_at) moments.push(r.opens_at)
      if (r.ends_at) moments.push(r.ends_at)
      const nextClue = (r.content as { next_clue_at?: string | null }).next_clue_at
      if (nextClue) moments.push(nextClue)
    }
    if (data.session.phase === 'submissions' && data.session.submissions_deadline) {
      moments.push(data.session.submissions_deadline)
    }
    const timers = moments
      .map((iso) => Date.parse(iso) - serverNow() + 350)
      .filter((delay) => delay > 0 && delay < 15 * 60_000)
      .map((delay) => window.setTimeout(() => void queryClient.invalidateQueries({ queryKey }), delay))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [data, queryClient, queryKey])

  return {
    state: query.data,
    error: query.error,
    isLoading: query.isLoading,
    connected,
    online,
    hostOnline,
    refetch: () => void query.refetch(),
  }
}
