import { useEffect } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'

/**
 * A number that counts up (or down) to its new value. The text changes outside
 * React, so a count-up costs no re-renders. With reduced motion it changes at
 * once. Give the real value to assistive tech on a parent (an aria-label or
 * visible text nearby): the in-between numbers mean nothing.
 */
export function CountUp({ value, className, duration = 0.6 }: { value: number; className?: string; duration?: number }) {
  const reduce = useReducedMotion()
  const shown = useMotionValue(value)
  const text = useTransform(shown, (v) => Math.round(v).toLocaleString())
  useEffect(() => {
    if (reduce) {
      shown.set(value)
      return
    }
    const controls = animate(shown, value, { duration, ease: [0.2, 0.8, 0.2, 1] })
    return () => controls.stop()
  }, [shown, value, reduce, duration])
  return <motion.span className={className}>{text}</motion.span>
}
