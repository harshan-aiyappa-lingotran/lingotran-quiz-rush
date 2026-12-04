import { Component, type ErrorInfo, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { AlertTriangle, Loader2, RefreshCw, Sparkles, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isStaleBuildError, reloadOntoNewBuild } from '@/lib/staleBuild'
import { cn } from '@/lib/utils'
import { QuizRushMark } from './BrandLogo'

export function PageLoader({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex min-h-[50vh] flex-col items-center justify-center gap-4', className)} role="status">
      <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.4 }}>
        <QuizRushMark size="lg" />
      </motion.div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {label}
      </p>
    </div>
  )
}

export function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('glass flex flex-col items-center gap-3 rounded-3xl px-6 py-12 text-center', className)}
    >
      <motion.span
        className="grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30"
        animate={{ rotate: [0, -8, 8, 0] }}
        transition={settle(3, { repeatDelay: 1 })}
        aria-hidden
      >
        <Icon className="size-8" />
      </motion.span>
      <h3 className="text-lg font-bold">{title}</h3>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action}
    </motion.div>
  )
}

export function ErrorPanel({ title = 'Something went wrong', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="glass mx-auto flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center" role="alert">
      <AlertTriangle className="size-10 text-electric" />
      <h2 className="text-xl font-bold">{title}</h2>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <div className="flex gap-2">
        {onRetry && (
          <Button onClick={onRetry} variant="secondary">
            <RefreshCw className="size-4" /> Try again
          </Button>
        )}
        {/* Plain link on purpose: ErrorBoundary renders this outside the router. */}
        <Button asChild variant="ghost">
          <a href="/">Home</a>
        </Button>
      </div>
    </div>
  )
}

/** Catches render errors so one broken widget never blanks a live game. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // A tab left open across a deploy asks for code files that no longer exist.
    if (isStaleBuildError(error) && reloadOntoNewBuild()) return
    console.error('QuizRush UI error', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-dvh place-items-center p-6">
          <ErrorPanel
            title="Oops — the screen tripped over"
            message="Your game is safe on the server. Reload to pick up exactly where you left off."
            onRetry={() => window.location.reload()}
          />
        </div>
      )
    }
    return this.props.children
  }
}
