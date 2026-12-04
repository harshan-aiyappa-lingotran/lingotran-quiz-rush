import { Feather, HeartHandshake, Palette, ScanSearch, Trophy, VenetianMask, Zap, type LucideIcon } from 'lucide-react'

/**
 * Icons for the fun awards computed by `private.compute_awards()`.
 * The database still sends an `emoji` field; the UI ignores it and maps the
 * award `key` to a Lucide icon instead (unknown keys fall back to a trophy).
 */
const AWARD_ICONS: Record<string, { icon: LucideIcon; tone: string }> = {
  speed_demon: { icon: Zap, tone: 'from-game-amber to-game-coral' },
  lie_detector: { icon: ScanSearch, tone: 'from-game-sky to-electric' },
  master_of_deception: { icon: VenetianMask, tone: 'from-violet to-game-pink' },
  free_spirit: { icon: Feather, tone: 'from-game-mint to-game-sky' },
  crowd_whisperer: { icon: HeartHandshake, tone: 'from-game-pink to-game-coral' },
  most_creative: { icon: Palette, tone: 'from-game-lime to-game-mint' },
}

const FALLBACK = { icon: Trophy, tone: 'from-game-amber to-game-coral' }

export function awardVisual(key: string): { icon: LucideIcon; tone: string } {
  return AWARD_ICONS[key] ?? FALLBACK
}
