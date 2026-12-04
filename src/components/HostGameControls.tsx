import { Eye, EyeOff, Pause, Play, SkipForward, Square, Trophy } from 'lucide-react'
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

/**
 * Host control bar. Buttons only *request* actions; the database decides
 * whether the caller is the host and whether the action is valid.
 */
export function HostGameControls({
  stage,
  isLastRound,
  busy,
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
        <Button size="lg" onClick={onCloseSubmissions} disabled={busy} className="bg-brand-gradient text-white">
          <Play className="size-4" /> Start voting
        </Button>
      )}
      {answering && (
        <Button size="lg" onClick={onReveal} disabled={busy} className="bg-brand-gradient text-white">
          <Eye className="size-4" /> Reveal now
        </Button>
      )}
      {(stage === 'revealed' || stage === 'between_rounds') && (
        <Button size="lg" onClick={onNext} disabled={busy} className="bg-brand-gradient text-white">
          {isLastRound ? <Trophy className="size-4" /> : <SkipForward className="size-4" />}
          {isLastRound ? 'Final results' : 'Next round'}
        </Button>
      )}
      {stage === 'paused' ? (
        <Button size="lg" variant="secondary" onClick={onResume} disabled={busy}>
          <Play className="size-4" /> Resume
        </Button>
      ) : (
        stage !== 'completed' && (
          <Button size="lg" variant="secondary" onClick={onPause} disabled={busy}>
            <Pause className="size-4" /> Pause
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
                The current round will be scored and everyone will see the final results. This cannot be undone.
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
