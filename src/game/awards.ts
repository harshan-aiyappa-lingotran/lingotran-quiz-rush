import { Feather, HeartHandshake, Palette, ScanSearch, Trophy, VenetianMask, Zap, type LucideIcon } from 'lucide-react'

/**
 * Icons for the fun awards computed by `private.compute_awards()`.
 * The database still sends an `emoji` field; the UI ignores it and maps the
 * award `key` to a Lucide icon instead (unknown keys fall back to a trophy).
 */
const AWARD_ICONS: Record<string, { icon: LucideIcon }> = {
  speed_demon: { icon: Zap },
  lie_detector: { icon: ScanSearch },
  master_of_deception: { icon: VenetianMask },
  free_spirit: { icon: Feather },
  crowd_whisperer: { icon: HeartHandshake },
  most_creative: { icon: Palette },
}

const FALLBACK = { icon: Trophy }

export function awardVisual(key: string): { icon: LucideIcon } {
  return AWARD_ICONS[key] ?? FALLBACK
}
