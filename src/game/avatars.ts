import {
  Banana,
  Bird,
  Bot,
  Cat,
  Cloud,
  Cookie,
  Crown,
  Dog,
  Fish,
  Flame,
  Leaf,
  Orbit,
  Panda,
  PawPrint,
  Rabbit,
  Rocket,
  Shell,
  Snail,
  Snowflake,
  Sparkles,
  Squirrel,
  Turtle,
  Zap,
  type LucideIcon,
} from 'lucide-react'

// Player avatars. The ids must match private.valid_avatar() in the database;
// only the rendering (icon + label + gradient) lives here.
export interface AvatarDef {
  id: string
  icon: LucideIcon
  label: string
  /** two gradient stops (CSS colours) */
  from: string
  to: string
}

export const AVATARS: readonly AvatarDef[] = [
  { id: 'fox', icon: Squirrel, label: 'Squirrel', from: '#ff8a4c', to: '#ff4d6d' },
  { id: 'owl', icon: Bird, label: 'Bird', from: '#a78bfa', to: '#6d28d9' },
  { id: 'panda', icon: Panda, label: 'Panda', from: '#94a3b8', to: '#334155' },
  { id: 'tiger', icon: PawPrint, label: 'Paws', from: '#fbbf24', to: '#ea580c' },
  { id: 'octopus', icon: Shell, label: 'Shell', from: '#f472b6', to: '#be185d' },
  { id: 'unicorn', icon: Sparkles, label: 'Sparkle', from: '#e879f9', to: '#7c3aed' },
  { id: 'frog', icon: Turtle, label: 'Turtle', from: '#86efac', to: '#15803d' },
  { id: 'koala', icon: Cloud, label: 'Cloud', from: '#cbd5e1', to: '#64748b' },
  { id: 'penguin', icon: Snowflake, label: 'Snowflake', from: '#7dd3fc', to: '#1d4ed8' },
  { id: 'lion', icon: Crown, label: 'Crown', from: '#fcd34d', to: '#b45309' },
  { id: 'monkey', icon: Banana, label: 'Banana', from: '#d6a77a', to: '#7c4a1e' },
  { id: 'dragon', icon: Flame, label: 'Flame', from: '#4ade80', to: '#0f766e' },
  { id: 'robot', icon: Bot, label: 'Robot', from: '#67e8f9', to: '#0e7490' },
  { id: 'alien', icon: Rocket, label: 'Rocket', from: '#bef264', to: '#4d7c0f' },
  { id: 'cat', icon: Cat, label: 'Cat', from: '#fda4af', to: '#e11d48' },
  { id: 'dog', icon: Dog, label: 'Dog', from: '#fdba74', to: '#9a3412' },
  { id: 'bear', icon: Cookie, label: 'Cookie', from: '#c08457', to: '#5b3415' },
  { id: 'rabbit', icon: Rabbit, label: 'Rabbit', from: '#f9a8d4', to: '#a21caf' },
  { id: 'whale', icon: Fish, label: 'Fish', from: '#60a5fa', to: '#1e3a8a' },
  { id: 'dino', icon: Snail, label: 'Snail', from: '#a3e635', to: '#166534' },
] as const

const BY_ID = new Map(AVATARS.map((a) => [a.id, a]))

export function getAvatar(id: string | null | undefined): AvatarDef {
  return BY_ID.get(id ?? '') ?? AVATARS[0]!
}

export function isValidAvatar(id: string): boolean {
  return BY_ID.has(id)
}

export function randomAvatarId(): string {
  return AVATARS[Math.floor(Math.random() * AVATARS.length)]!.id
}

export const TEAMS: readonly { id: number; name: string; color: string; icon: LucideIcon }[] = [
  { id: 1, name: 'Blue Comets', color: 'var(--color-game-sky)', icon: Orbit },
  { id: 2, name: 'Violet Volts', color: 'var(--color-violet)', icon: Zap },
  { id: 3, name: 'Coral Crushers', color: 'var(--color-game-coral)', icon: Flame },
  { id: 4, name: 'Mint Mavericks', color: 'var(--color-game-mint)', icon: Leaf },
]

export function teamName(team: number | null | undefined): string | null {
  if (!team) return null
  return TEAMS.find((t) => t.id === team)?.name ?? `Team ${team}`
}
