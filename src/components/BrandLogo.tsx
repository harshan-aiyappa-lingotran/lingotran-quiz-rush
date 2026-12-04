import { motion } from 'framer-motion'
import { Link } from 'react-router'
import { Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import lingotranIcon from '@/assets/brand/lingotran-icon.png'
import lingotranWordmarkWhite from '@/assets/brand/lingotran-wordmark-white.png'
import lingotranWordmarkPurple from '@/assets/brand/lingotran-wordmark-purple.png'

/** QuizRush product mark: bolt tile + wordmark. */
export function QuizRushMark({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const s = {
    sm: { tile: 'size-7 rounded-lg', icon: 'size-4', text: 'text-lg' },
    md: { tile: 'size-9 rounded-xl', icon: 'size-5', text: 'text-xl' },
    lg: { tile: 'size-12 rounded-2xl', icon: 'size-7', text: 'text-3xl' },
    xl: { tile: 'size-16 rounded-2xl', icon: 'size-9', text: 'text-5xl' },
  }[size]
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <motion.span
        className={cn('bg-brand-gradient grid place-items-center shadow-lg shadow-violet/30', s.tile)}
        whileHover={{ rotate: -8, scale: 1.08 }}
        transition={{ type: 'spring', stiffness: 400, damping: 15 }}
      >
        <Zap className={cn('fill-white text-white', s.icon)} aria-hidden />
      </motion.span>
      <span className={cn('font-black tracking-tight', s.text)}>
        Quiz<span className="text-gradient">Rush</span>
      </span>
    </span>
  )
}

export function BrandLogo({ size = 'md', to = '/', className }: { size?: 'sm' | 'md' | 'lg'; to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center rounded-xl focus-visible:ring-2', className)} aria-label="QuizRush home">
      <QuizRushMark size={size} />
    </Link>
  )
}

/** "Powered by Lingotran" — uses the official Lingotran artwork. */
export function PoweredByLingotran({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <a
      href="https://lingotran.com"
      target="_blank"
      rel="noreferrer"
      className={cn(
        'group inline-flex items-center gap-2 text-xs font-medium transition-opacity hover:opacity-100',
        tone === 'dark' ? 'text-white/60 opacity-90' : 'text-lingotran opacity-90',
        className,
      )}
    >
      <span>Powered by</span>
      <img
        src={tone === 'dark' ? lingotranWordmarkWhite : lingotranWordmarkPurple}
        alt="Lingotran"
        className="h-5 w-auto transition-transform group-hover:scale-105"
        loading="lazy"
      />
    </a>
  )
}

/** The Lingotran graduation-cap icon on a white rounded tile (reads well on dark). */
export function LingotranBadge({ className }: { className?: string }) {
  return (
    <span className={cn('grid place-items-center rounded-xl bg-white p-1 shadow-md', className)}>
      <img src={lingotranIcon} alt="Lingotran" className="size-full object-contain" />
    </span>
  )
}

export { lingotranIcon, lingotranWordmarkPurple, lingotranWordmarkWhite }
