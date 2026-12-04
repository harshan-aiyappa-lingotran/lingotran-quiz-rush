import { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

// Lingotran purple and its derived tints, plus the game accents (all readable on light and dark).
const COLORS = ['#410099', '#6d28d9', '#a78bfa', '#ff5d8f', '#ffb020', '#2dd4a7', '#5b8cff']

/**
 * Lightweight confetti burst built with Framer Motion (no extra dependency).
 * Renders `pieces` particles that fall and spin once, then stay hidden.
 */
export function ConfettiCelebration({ pieces = 90, fire = true, origin = 'top' }: { pieces?: number; fire?: boolean; origin?: 'top' | 'center' }) {
  const reduce = useReducedMotion()
  const particles = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        drift: (Math.random() - 0.5) * 40,
        delay: Math.random() * 0.5,
        duration: 2.2 + Math.random() * 1.8,
        rotate: (Math.random() - 0.5) * 900,
        size: 6 + Math.random() * 8,
        round: Math.random() > 0.6,
        color: COLORS[i % COLORS.length],
      })),
    [pieces],
  )
  if (!fire || reduce) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {particles.map((p) => (
        <motion.span
          key={p.id}
          className="absolute block"
          style={{
            left: `${p.x}%`,
            top: origin === 'top' ? '-5%' : '45%',
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            borderRadius: p.round ? 999 : 2,
            backgroundColor: p.color,
          }}
          initial={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
          animate={{
            y: origin === 'top' ? '115vh' : ['0vh', '-35vh', '70vh'],
            x: `${p.drift}vw`,
            rotate: p.rotate,
            opacity: [1, 1, 0],
          }}
          transition={{ duration: p.duration, delay: p.delay, ease: origin === 'top' ? 'easeIn' : 'easeOut' }}
        />
      ))}
    </div>
  )
}
