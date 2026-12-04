import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

/** The prompt area of a round: index, prompt, optional visual. */
export function QuestionCard({
  roundIndex,
  roundCount,
  eyebrow,
  prompt,
  visual,
  children,
  size = 'lg',
  className,
}: {
  roundIndex?: number
  roundCount?: number
  eyebrow?: string
  prompt: ReactNode
  visual?: ReactNode
  children?: ReactNode
  size?: 'md' | 'lg' | 'xl'
  className?: string
}) {
  const text = { md: 'text-xl md:text-2xl', lg: 'text-2xl md:text-4xl', xl: 'text-3xl md:text-5xl' }[size]
  return (
    <motion.section
      initial={{ opacity: 0, y: 30, rotateX: -12 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 22 }}
      className={cn('glass relative overflow-hidden rounded-3xl p-6 text-center md:p-10', className)}
      style={{ transformPerspective: 900 }}
    >
      <div className="bg-brand-gradient absolute inset-x-0 top-0 h-1" aria-hidden />
      {(roundIndex || eyebrow) && (
        <p className="mb-3 text-xs font-bold tracking-[0.25em] text-muted-foreground uppercase">
          {eyebrow}
          {eyebrow && roundIndex ? ' · ' : ''}
          {roundIndex ? `Round ${roundIndex}${roundCount ? ` of ${roundCount}` : ''}` : ''}
        </p>
      )}
      {visual && (
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 14 }}
          className="mb-4 text-5xl md:text-7xl"
        >
          {visual}
        </motion.div>
      )}
      <h2 className={cn('font-extrabold leading-tight', text)}>{prompt}</h2>
      {children && <div className="mt-6">{children}</div>}
    </motion.section>
  )
}
