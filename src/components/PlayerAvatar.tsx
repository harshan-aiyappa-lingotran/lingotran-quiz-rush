import { motion } from 'framer-motion'
import { getAvatar } from '@/game/avatars'
import { cn } from '@/lib/utils'

const SIZES = {
  xs: { tile: 'size-7', icon: 'size-3.5' },
  sm: { tile: 'size-9', icon: 'size-4.5' },
  md: { tile: 'size-12', icon: 'size-6' },
  lg: { tile: 'size-16', icon: 'size-8' },
  xl: { tile: 'size-24', icon: 'size-12' },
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
  const Icon = a.icon
  return (
    <motion.span
      className={cn('relative inline-grid shrink-0 place-items-center rounded-full shadow-md ring-2 ring-overlay/15', SIZES[size].tile, className)}
      style={{ backgroundImage: `linear-gradient(135deg, ${a.from}, ${a.to})` }}
      initial={animate ? { scale: 0, rotate: -30 } : false}
      animate={animate ? { scale: 1, rotate: 0 } : undefined}
      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      role="img"
      aria-label={a.label}
    >
      <Icon className={cn('text-white drop-shadow-sm', SIZES[size].icon)} strokeWidth={2.25} aria-hidden />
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
