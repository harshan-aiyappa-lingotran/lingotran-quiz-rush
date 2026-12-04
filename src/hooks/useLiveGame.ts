import { useEffect, useMemo, useRef } from 'react'
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { serverNow } from '@/data/clock'
import { QuizRushError } from '@/data/errors'
import { getHostState, pollHostState } from '@/data/host'
import { getPlayerState, pollPlayerState } from '@/data/player'
import { isSupabaseConfigured, supabase } from '@/data/supabase'
import type { GameState, PlayerCredentials, PollState } from '@/data/types'

/**
 * Live game state for the host or a player.
 *
 * Source of truth: `get_host_state` / `get_player_state`, which also apply the
 * server-clock transitions. To fit 200 players in the Supabase Free plan
 * (200 Realtime connections and 100 messages/s per project), clients poll a
 * tiny RPC (players every 2 s, the host every second) and refetch the full
 * state only when its `version` changes. Counters such as answers so far, live
 * poll results and players in the room are merged straight from the poll.
 *
 * The host also listens for Realtime `state` events (a handful per round) so
 * the big screen moves the instant a round is revealed. Players open no
 * websocket at all.
 */
export interface LiveGame {
  state: GameState | undefined
  error: Error | null
  isLoading: boolean
  /** The last poll reached the server. */
  connected: boolean
  /** Host only: players seen in the last 45 s. */
  online: Set<string>
  /** Player only: the host screen is open. */
  hostOnline: boolean
  refetch: () => void
}

const FATAL = new Set(['not_a_player', 'player_removed', 'not_session_host', 'not_configured', 'not_authenticated'])
const isFatal = (err: unknown) => err instanceof QuizRushError && FATAL.has(err.code)

const PLAYER_POLL_MS = 2000
const HOST_POLL_MS = 1000
const HOST_HIDDEN_POLL_MS = 5000
/** A deadline has passed but the server hasn't shown the transition yet. */
const PENDING_POLL_MS = 700
/** Players in the lobby: refresh the "who's here" chips (the count is live). */
const LOBBY_ROSTER_MS = 15_000

export function gameQueryKey(role: 'host' | 'player', sessionId: string, playerId?: string): QueryKey {
  return ['game', role, sessionId, playerId ?? null]
}

/** Deadlines after which the server will change the state. */
function deadlines(state: GameState): number[] {
  if (state.session.status !== 'in_progress') return []
  const out: number[] = []
  const r = state.round
  if (r && (r.status === 'active' || r.status === 'voting')) {
    if (r.ends_at) out.push(Date.parse(r.ends_at))
    const nextClue = (r.content as { next_clue_at?: string | null }).next_clue_at
    if (nextClue) out.push(Date.parse(nextClue))
  }
  if (state.session.phase === 'submissions' && state.session.submissions_deadline) {
    out.push(Date.parse(state.session.submissions_deadline))
  }
  return out
}

/** True for 30 s after a deadline whose transition we haven't seen yet. */
function transitionPending(state: GameState | undefined): boolean {
  if (!state) return false
  const now = serverNow()
  return deadlines(state).some((at) => now >= at + 300 && now - at < 30_000)
}

function mergePoll(old: GameState, p: PollState): GameState {
  const session = {
    ...old.session,
    player_count: p.player_count,
    ...(p.submission_count !== undefined && { submission_count: p.submission_count }),
    ...(p.host_online !== undefined && { host_online: p.host_online }),
  }
  const round =
    old.round && p.round_id === old.round.id
      ? {
          ...old.round,
          answered_count: p.answered_count ?? old.round.answered_count,
          eligible_count: p.eligible_count ?? old.round.eligible_count,
          ...(p.live_counts && { live_counts: p.live_counts }),
        }
      : old.round
  // Structural sharing keeps unchanged objects identical, so this re-renders
  // only when a counter actually moved.
  return { ...old, session, round }
}

export function useLiveGame(sessionId: string, role: 'host' | 'player', creds?: PlayerCredentials | null): LiveGame {
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => gameQueryKey(role, sessionId, creds?.playerId), [role, sessionId, creds?.playerId])
  const pollKey = useMemo(() => [...queryKey, 'poll'], [queryKey])
  const enabled = isSupabaseConfigured && (role === 'host' || Boolean(creds))

  // Full state: on mount, when the version changes, after the user's own
  // actions (callers invalidate gameQueryKey) and on Realtime signals.
  const lastFullFetch = useRef(0)
  const query = useQuery({
    queryKey,
    enabled,
    queryFn: () => {
      lastFullFetch.current = Date.now()
      return role === 'host' ? getHostState(sessionId) : getPlayerState(creds!)
    },
    staleTime: Infinity,
    refetchInterval: (q) => {
      const status = q.state.data?.session.status
      return role === 'player' && (status === 'created' || status === 'waiting') ? LOBBY_ROSTER_MS : false
    },
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (count, err) => !isFatal(err) && count < 3,
  })

  // Cheap poll. It also advances the server clock (reveals at deadlines).
  const poll = useQuery({
    queryKey: pollKey,
    enabled: enabled && !isFatal(query.error),
    queryFn: () => (role === 'host' ? pollHostState(sessionId) : pollPlayerState(creds!)),
    refetchInterval: (q) => {
      if (isFatal(q.state.error)) return false
      const state = queryClient.getQueryData<GameState>(queryKey)
      if (state?.session.status === 'completed') return false
      if (transitionPending(state)) return PENDING_POLL_MS
      if (role === 'player') return PLAYER_POLL_MS
      return document.visibilityState === 'hidden' ? HOST_HIDDEN_POLL_MS : HOST_POLL_MS
    },
    // A host screen in a background tab still counts as "host online".
    refetchIntervalInBackground: role === 'host',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    retry: (count, err) => !isFatal(err) && count < 2,
    retryDelay: 1000,
    staleTime: 0,
  })

  // Apply each poll: refetch on a new version, otherwise just merge counters.
  const pollData = poll.data
  useEffect(() => {
    if (!pollData) return
    const current = queryClient.getQueryData<GameState>(queryKey)
    if (current) queryClient.setQueryData<GameState>(queryKey, (old) => (old ? mergePoll(old, pollData) : old))
    if (!current || current.version !== pollData.version) {
      void queryClient.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false })
    }
  }, [pollData, queryClient, queryKey])

  // Host: Realtime signals for instant transitions (`state`, a few per round)
  // and arrivals (`players`, one per join; at most one refetch a second, the
  // poll catches the rest).
  useEffect(() => {
    if (!enabled || role !== 'host') return
    const refetch = () => queryClient.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false })
    const channel = supabase.channel(`quizrush:${sessionId}`, {
      config: { private: false, broadcast: { self: false } },
    })
    channel
      .on('broadcast', { event: 'state' }, () => void refetch())
      .on('broadcast', { event: 'players' }, () => {
        if (Date.now() - lastFullFetch.current > 1000) void refetch()
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [enabled, role, sessionId, queryClient, queryKey])

  // At each server deadline, ask right away instead of waiting for the next
  // poll. Players spread out over ~0.8 s so 200 phones don't arrive together.
  const data = query.data
  useEffect(() => {
    if (!data) return
    const timers = deadlines(data)
      .map((at) => at - serverNow() + 250 + (role === 'host' ? 0 : Math.random() * 800))
      .filter((delay) => delay > 0 && delay < 15 * 60_000)
      .map((delay) =>
        window.setTimeout(() => {
          if (role === 'host') void queryClient.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false })
          else void queryClient.refetchQueries({ queryKey: pollKey, exact: true })
        }, delay),
      )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [data, role, queryClient, queryKey, pollKey])

  // A player's own answer may be the last one the round was waiting for: ask
  // now (the server reveals early) instead of at the next poll.
  const answeredRound = role === 'player' && data?.round?.mine ? data.round.id : null
  useEffect(() => {
    if (answeredRound) void queryClient.refetchQueries({ queryKey: pollKey, exact: true })
  }, [answeredRound, queryClient, pollKey])

  const players = data?.players
  const online = useMemo(
    () => new Set(role === 'host' ? (players ?? []).filter((p) => p.online).map((p) => p.id) : []),
    [players, role],
  )

  // Keep showing the game through transient network errors; only surface an
  // error when there is nothing to show or the player can't continue.
  const fatalPollError = isFatal(poll.error) ? poll.error : null
  const error = fatalPollError ?? (query.error && (isFatal(query.error) || !data) ? query.error : null)

  return {
    state: data,
    error,
    isLoading: query.isLoading,
    connected: !poll.isError && poll.failureCount === 0 && poll.fetchStatus !== 'paused',
    online,
    hostOnline: role === 'host' || (data?.session.host_online ?? true),
    refetch: () => {
      void query.refetch()
      void poll.refetch()
    },
  }
}
