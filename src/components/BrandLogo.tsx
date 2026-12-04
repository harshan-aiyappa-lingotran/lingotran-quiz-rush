import { motion } from 'framer-motion'
import { Link } from 'react-router'
import { Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import lingotranIcon from '@/assets/brand/lingotran-icon.png'
import lingotranWordmarkWhite from '@/assets/brand/lingotran-wordmark-white.png'
import lingotranWordmarkPurple from '@/assets/brand/lingotran-wordmark-purple.png'

/**
 * Brand architecture: Lingotran is the parent brand, QuizRush is a Lingotran
 * product. Every product lockup leads with the official Lingotran artwork.
 *
 * `tone` describes the surface the logo sits on:
 *  - auto  → follows the light/dark theme (purple artwork on light, white on dark)
 *  - dark  → always on a dark or brand-coloured surface (white artwork)
 *  - light → always on a white surface, e.g. the printable QR card (purple artwork)
 */
export type BrandTone = 'auto' | 'dark' | 'light'

/** Official Lingotran wordmark (graduation cap in the "o"). Size it with a height class. */
export function LingotranWordmark({ tone = 'auto', className }: { tone?: BrandTone; className?: string }) {
  const base = cn('h-6 w-auto shrink-0 select-none', className)
  if (tone === 'dark') return <img src={lingotranWordmarkWhite} alt="Lingotran" className={base} draggable={false} />
  if (tone === 'light') return <img src={lingotranWordmarkPurple} alt="Lingotran" className={base} draggable={false} />
  return (
    <>
      <img src={lingotranWordmarkPurple} alt="Lingotran" className={cn(base, 'dark:hidden')} draggable={false} />
      <img src={lingotranWordmarkWhite} alt="Lingotran" className={cn(base, 'hidden dark:block')} draggable={false} />
    </>
  )
}

type MarkSize = 'sm' | 'md' | 'lg' | 'xl'

const INLINE: Record<MarkSize, { word: string; bar: string; text: string; bolt: string; gap: string }> = {
  sm: { word: 'h-5', bar: 'h-4', text: 'text-base', bolt: 'size-3.5', gap: 'gap-2' },
  md: { word: 'h-7', bar: 'h-6', text: 'text-xl', bolt: 'size-4', gap: 'gap-2.5' },
  lg: { word: 'h-9', bar: 'h-8', text: 'text-3xl', bolt: 'size-6', gap: 'gap-3' },
  xl: { word: 'h-14', bar: 'h-12', text: 'text-5xl', bolt: 'size-9', gap: 'gap-4' },
}
const STACKED: Record<MarkSize, { word: string; text: string; bolt: string }> = {
  sm: { word: 'h-4', text: 'text-xl', bolt: 'size-4' },
  md: { word: 'h-5', text: 'text-2xl', bolt: 'size-5' },
  lg: { word: 'h-7', text: 'text-4xl', bolt: 'size-7' },
  xl: { word: 'h-10', text: 'text-6xl', bolt: 'size-11' },
}

/** "QuizRush" product name: bolt + Quiz + brand-purple Rush, tuned per surface tone. */
function ProductName({ tone, text, bolt }: { tone: BrandTone; text: string; bolt: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 leading-none font-black tracking-tight', text)}>
      <motion.span
        className="inline-grid"
        whileHover={{ rotate: -14, scale: 1.2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 14 }}
        aria-hidden
      >
        <Zap
          className={cn(
            'fill-current',
            bolt,
            tone === 'dark' ? 'text-lingotran-200' : tone === 'light' ? 'text-lingotran-500' : 'text-electric',
          )}
        />
      </motion.span>
      <span className={tone === 'dark' ? 'text-white' : tone === 'light' ? 'text-lingotran' : undefined}>
        Quiz
        <span className={tone === 'dark' ? 'text-lingotran-200' : tone === 'light' ? 'text-lingotran-500' : 'text-electric'}>
          Rush
        </span>
      </span>
    </span>
  )
}

/**
 * Lingotran QuizRush lockup. `inline` (default for sm/md): [lingotran] | ⚡QuizRush.
 * `stacked` (default for lg/xl): the Lingotran wordmark above a large QuizRush.
 */
export function QuizRushMark({
  size = 'md',
  tone = 'auto',
  layout,
  className,
}: {
  size?: MarkSize
  tone?: BrandTone
  layout?: 'inline' | 'stacked'
  className?: string
}) {
  const mode = layout ?? (size === 'lg' || size === 'xl' ? 'stacked' : 'inline')
  if (mode === 'stacked') {
    const s = STACKED[size]
    return (
      <span className={cn('inline-flex flex-col items-center gap-1.5', className)}>
        <LingotranWordmark tone={tone} className={s.word} />
        <ProductName tone={tone} text={s.text} bolt={s.bolt} />
      </span>
    )
  }
  const s = INLINE[size]
  return (
    <span className={cn('inline-flex items-center', s.gap, className)}>
      <LingotranWordmark tone={tone} className={s.word} />
      <span
        aria-hidden
        className={cn('w-px rounded-full', s.bar, tone === 'dark' ? 'bg-white/30' : tone === 'light' ? 'bg-lingotran/25' : 'bg-foreground/20')}
      />
      <ProductName tone={tone} text={s.text} bolt={s.bolt} />
    </span>
  )
}

/** Lockup that links home (headers, sidebar). */
export function BrandLogo({
  size = 'md',
  to = '/',
  tone = 'auto',
  layout,
  className,
}: {
  size?: MarkSize
  to?: string
  tone?: BrandTone
  layout?: 'inline' | 'stacked'
  className?: string
}) {
  return (
    <Link
      to={to}
      className={cn('inline-flex items-center rounded-xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring', className)}
      aria-label="Lingotran QuizRush — home"
    >
      <QuizRushMark size={size} tone={tone} layout={layout} />
    </Link>
  )
}

/** "A product of Lingotran" endorsement with the official wordmark — footers and big screens. */
export function PoweredByLingotran({ tone = 'auto', className }: { tone?: BrandTone; className?: string }) {
  return (
    <a
      href="https://lingotran.com"
      target="_blank"
      rel="noreferrer"
      className={cn(
        'group inline-flex items-center gap-2 text-xs font-medium transition-colors',
        tone === 'dark' ? 'text-white/70 hover:text-white' : tone === 'light' ? 'text-lingotran/80' : 'text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      <span>A product of</span>
      <LingotranWordmark tone={tone} className="h-5 transition-transform duration-200 group-hover:scale-105" />
    </a>
  )
}

/** The Lingotran graduation-cap icon on a white tile — reads on both themes. */
export function LingotranBadge({ className }: { className?: string }) {
  return (
    <span className={cn('grid place-items-center rounded-xl bg-white p-1 shadow-md ring-1 ring-lingotran/10', className)}>
      <img src={lingotranIcon} alt="Lingotran" className="size-full object-contain" draggable={false} />
    </span>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export { lingotranIcon, lingotranWordmarkPurple, lingotranWordmarkWhite }
