type Ease = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut'

/**
 * A looping flourish that settles: it repeats for about five seconds at most,
 * then rests on its first frame. Endless movement beside other content fails
 * WCAG 2.2.2 (Pause, Stop, Hide), distracts, and makes a moving button hard to
 * click. Loading spinners are the exception: they stop when loading does.
 */
export function settle(duration: number, opts: { repeatDelay?: number; ease?: Ease } = {}) {
  const gap = opts.repeatDelay ?? 0
  const cycles = Math.max(1, Math.floor((5 + gap) / (duration + gap)))
  return { duration, ...opts, repeat: cycles - 1 }
}

/**
 * A screen or page swap: the new content fades and rises in quickly, and the
 * old content goes at once. Nothing waits for an exit animation, so input and
 * data loading start on the first frame.
 */
export const SCREEN_IN = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: 'easeOut' as Ease },
}
