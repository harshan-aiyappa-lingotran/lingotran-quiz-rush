import { motion } from 'framer-motion'
import { getAvatar } from '@/game/avatars'
import { cn } from '@/lib/utils'

const SIZES = {
  xs: 'size-7 text-base',
  sm: 'size-9 text-lg',
  md: 'size-12 text-2xl',
  lg: 'size-16 text-3xl',
  xl: 'size-24 text-5xl',
} as const

export function PlayerAvatar({
  avatar,
  size = 'md',
  online,
  className,
  animate = false,
}: {
  avatar: string
  size?: keyof typeof SIZES
  online?: boolean
  className?: string
  animate?: boolean
}) {
  const a = getAvatar(avatar)
  return (
    <motion.span
      className={cn('relative inline-grid shrink-0 place-items-center rounded-full shadow-md ring-2 ring-white/15', SIZES[size], className)}
      style={{ backgroundImage: `linear-gradient(135deg, ${a.from}, ${a.to})` }}
      initial={animate ? { scale: 0, rotate: -30 } : false}
      animate={animate ? { scale: 1, rotate: 0 } : undefined}
      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      role="img"
      aria-label={a.label}
    >
      <span className="drop-shadow-sm" aria-hidden>
        {a.emoji}
      </span>
      {online !== undefined && (
        <span
          className={cn(
            'absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-background',
            online ? 'bg-success' : 'bg-muted-foreground/60',
          )}
          aria-label={online ? 'online' : 'offline'}
        />
      )}
    </motion.span>
  )
}
