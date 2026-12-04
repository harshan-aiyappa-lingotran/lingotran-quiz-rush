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
// only the rendering (icon + label + brand tint) lives here.
export interface AvatarDef {
  id: string
  icon: LucideIcon
  label: string
  /** Solid Lingotran tint behind the white icon (each passes 4.5:1 with white). */
  tint: string
}

/** Four steps of the brand scale; avatars cycle through them so a crowd stays easy to scan. */
const TINTS = ['bg-lingotran-500', 'bg-lingotran-600', 'bg-lingotran-700', 'bg-lingotran-800'] as const

export const AVATARS: readonly AvatarDef[] = [
  { id: 'fox', icon: Squirrel, label: 'Squirrel', tint: TINTS[0] },
  { id: 'owl', icon: Bird, label: 'Bird', tint: TINTS[1] },
  { id: 'panda', icon: Panda, label: 'Panda', tint: TINTS[2] },
  { id: 'tiger', icon: PawPrint, label: 'Paws', tint: TINTS[3] },
  { id: 'octopus', icon: Shell, label: 'Shell', tint: TINTS[0] },
  { id: 'unicorn', icon: Sparkles, label: 'Sparkle', tint: TINTS[1] },
  { id: 'frog', icon: Turtle, label: 'Turtle', tint: TINTS[2] },
  { id: 'koala', icon: Cloud, label: 'Cloud', tint: TINTS[3] },
  { id: 'penguin', icon: Snowflake, label: 'Snowflake', tint: TINTS[0] },
  { id: 'lion', icon: Crown, label: 'Crown', tint: TINTS[1] },
  { id: 'monkey', icon: Banana, label: 'Banana', tint: TINTS[2] },
  { id: 'dragon', icon: Flame, label: 'Flame', tint: TINTS[3] },
  { id: 'robot', icon: Bot, label: 'Robot', tint: TINTS[0] },
  { id: 'alien', icon: Rocket, label: 'Rocket', tint: TINTS[1] },
  { id: 'cat', icon: Cat, label: 'Cat', tint: TINTS[2] },
  { id: 'dog', icon: Dog, label: 'Dog', tint: TINTS[3] },
  { id: 'bear', icon: Cookie, label: 'Cookie', tint: TINTS[0] },
  { id: 'rabbit', icon: Rabbit, label: 'Rabbit', tint: TINTS[1] },
  { id: 'whale', icon: Fish, label: 'Fish', tint: TINTS[2] },
  { id: 'dino', icon: Snail, label: 'Snail', tint: TINTS[3] },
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

// Team markers use four steps of the brand scale (see --team-* in index.css);
// teams are always labelled by name and icon as well, never colour alone.
export const TEAMS: readonly { id: number; name: string; color: string; icon: LucideIcon }[] = [
  { id: 1, name: 'Blue Comets', color: 'var(--team-1)', icon: Orbit },
  { id: 2, name: 'Violet Volts', color: 'var(--team-2)', icon: Zap },
  { id: 3, name: 'Coral Crushers', color: 'var(--team-3)', icon: Flame },
  { id: 4, name: 'Mint Mavericks', color: 'var(--team-4)', icon: Leaf },
]

export function teamName(team: number | null | undefined): string | null {
  if (!team) return null
  return TEAMS.find((t) => t.id === team)?.name ?? `Team ${team}`
}
