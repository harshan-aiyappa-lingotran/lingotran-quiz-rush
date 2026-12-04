import type { SessionInfo } from '@/data/types'
import { sessionStatusLabel } from '@/game/engine'
import { cn } from '@/lib/utils'

const STYLES: Record<SessionInfo['status'], string> = {
  created: 'bg-overlay/10 text-muted-foreground',
  waiting: 'bg-primary/12 text-electric dark:bg-primary/25',
  in_progress: 'bg-success/15 text-success',
  paused: 'bg-warning/15 text-warning',
  completed: 'bg-overlay/10 text-foreground',
}

export function SessionStatusBadge({
  session,
  className,
}: {
  session: Pick<SessionInfo, 'status' | 'phase' | 'end_reason'>
  className?: string
}) {
  const live = session.status === 'in_progress'
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        STYLES[session.status],
        session.status === 'completed' && session.end_reason === 'cancelled' && 'bg-overlay/10 text-muted-foreground',
        session.status === 'completed' && session.end_reason === 'expired' && 'bg-overlay/10 text-muted-foreground',
        className,
      )}
    >
      <span className="relative flex size-2">
        {live && <span className="absolute inline-flex size-full animate-ping-few rounded-full bg-success opacity-75" />}
        <span className="relative inline-flex size-2 rounded-full bg-current" />
      </span>
      {sessionStatusLabel(session)}
    </span>
  )
}
