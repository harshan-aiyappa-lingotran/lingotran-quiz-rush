import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  awardBonus,
  closeSubmissions,
  endSession,
  nextRound,
  openLobby,
  pauseSession,
  removePlayer,
  resumeSession,
  revealRound,
  startSession,
} from '@/data/host'
import { gameQueryKey } from './useLiveGame'

/** One host command as a mutation; success and failure both refetch authoritative state. */
function useAction<A extends unknown[]>(sessionId: string, fn: (...args: A) => Promise<unknown>, success?: string) {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: gameQueryKey('host', sessionId) })
    void queryClient.invalidateQueries({ queryKey: ['host-dashboard'] })
  }
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    onSuccess: () => {
      if (success) toast.success(success)
      refresh()
    },
    onError: (err) => {
      toast.error(err.message)
      refresh()
    },
  })
}

export function useHostActions(sessionId: string) {
  const open = useAction(sessionId, () => openLobby(sessionId))
  const start = useAction(sessionId, () => startSession(sessionId))
  const close = useAction(sessionId, () => closeSubmissions(sessionId))
  const reveal = useAction(sessionId, () => revealRound(sessionId))
  const next = useAction(sessionId, (expected: string | null) => nextRound(sessionId, expected))
  const pause = useAction(sessionId, () => pauseSession(sessionId), 'Game paused')
  const resume = useAction(sessionId, () => resumeSession(sessionId), 'Back in action!')
  const end = useAction(sessionId, () => endSession(sessionId))
  const remove = useAction(sessionId, (playerId: string) => removePlayer(sessionId, playerId), 'Player removed')
  const bonus = useAction(
    sessionId,
    (playerId: string, points: number, note?: string) => awardBonus(sessionId, playerId, points, note),
    'Bonus awarded ✨',
  )
  const busy = [start, close, reveal, next, pause, resume, end].some((m) => m.isPending)
  return { open, start, close, reveal, next, pause, resume, end, remove, bonus, busy }
}
