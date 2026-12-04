import { Eye, EyeOff, Loader2, Pause, Play, SkipForward, Square, Trophy } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import type { Stage } from '@/game/engine'

export type HostAction = 'reveal' | 'next' | 'pause' | 'resume' | 'close'

const spinner = <Loader2 className="size-4 animate-spin" aria-hidden />

/**
 * Host control bar. Buttons only *request* actions; the database decides
 * whether the caller is the host and whether the action is valid. While a
 * request is on its way, its button says so ("Revealing…"), so the host knows
 * the press landed before the room's screens change.
 */
export function HostGameControls({
  stage,
  isLastRound,
  busy,
  pending = null,
  showLeaderboard,
  onReveal,
  onNext,
  onPause,
  onResume,
  onEnd,
  onToggleLeaderboard,
  onCloseSubmissions,
}: {
  stage: Stage
  isLastRound: boolean
  busy: boolean
  /** The action whose request is in flight, if any. */
  pending?: HostAction | null
  showLeaderboard: boolean
  onReveal: () => void
  onNext: () => void
  onPause: () => void
  onResume: () => void
  onEnd: () => void
  onToggleLeaderboard: () => void
  onCloseSubmissions: () => void
}) {
  const answering = stage === 'answering' || stage === 'get_ready'
  return (
    <div className="glass flex flex-wrap items-center justify-center gap-2 rounded-2xl p-2" role="toolbar" aria-label="Host controls">
      {stage === 'submissions' && (
        <Button size="lg" onClick={onCloseSubmissions} disabled={busy}>
          {pending === 'close' ? spinner : <Play className="size-4" />} {pending === 'close' ? 'Starting voting…' : 'Start voting'}
        </Button>
      )}
      {answering && (
        <Button size="lg" onClick={onReveal} disabled={busy}>
          {pending === 'reveal' ? spinner : <Eye className="size-4" />} {pending === 'reveal' ? 'Revealing…' : 'Reveal now'}
        </Button>
      )}
      {(stage === 'revealed' || stage === 'between_rounds') && (
        <Button size="lg" onClick={onNext} disabled={busy}>
          {pending === 'next' ? spinner : isLastRound ? <Trophy className="size-4" /> : <SkipForward className="size-4" />}
          {pending === 'next' ? (isLastRound ? 'Finishing…' : 'Loading next…') : isLastRound ? 'Final results' : 'Next question'}
        </Button>
      )}
      {stage === 'paused' ? (
        <Button size="lg" variant="secondary" onClick={onResume} disabled={busy}>
          {pending === 'resume' ? spinner : <Play className="size-4" />} {pending === 'resume' ? 'Resuming…' : 'Resume'}
        </Button>
      ) : (
        stage !== 'completed' && (
          <Button size="lg" variant="secondary" onClick={onPause} disabled={busy}>
            {pending === 'pause' ? spinner : <Pause className="size-4" />} {pending === 'pause' ? 'Pausing…' : 'Pause'}
          </Button>
        )
      )}
      <Button size="lg" variant="ghost" onClick={onToggleLeaderboard} aria-pressed={showLeaderboard}>
        {showLeaderboard ? <EyeOff className="size-4" /> : <Trophy className="size-4" />}
        {showLeaderboard ? 'Hide scores' : 'Scores'}
      </Button>
      {stage !== 'completed' && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="lg" variant="destructive" disabled={busy}>
              <Square className="size-4" /> End
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>End this game now?</AlertDialogTitle>
              <AlertDialogDescription>
                The current question will be scored and everyone will see the final results. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep playing</AlertDialogCancel>
              <AlertDialogAction onClick={onEnd}>End game</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
