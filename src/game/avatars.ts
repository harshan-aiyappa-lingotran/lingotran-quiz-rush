// Player avatars. The ids must match private.valid_avatar() in the database.
export interface AvatarDef {
  id: string
  emoji: string
  label: string
  /** two gradient stops (CSS colours) */
  from: string
  to: string
}

export const AVATARS: readonly AvatarDef[] = [
  { id: 'fox', emoji: '🦊', label: 'Fox', from: '#ff8a4c', to: '#ff4d6d' },
  { id: 'owl', emoji: '🦉', label: 'Owl', from: '#a78bfa', to: '#6d28d9' },
  { id: 'panda', emoji: '🐼', label: 'Panda', from: '#94a3b8', to: '#334155' },
  { id: 'tiger', emoji: '🐯', label: 'Tiger', from: '#fbbf24', to: '#ea580c' },
  { id: 'octopus', emoji: '🐙', label: 'Octopus', from: '#f472b6', to: '#be185d' },
  { id: 'unicorn', emoji: '🦄', label: 'Unicorn', from: '#e879f9', to: '#7c3aed' },
  { id: 'frog', emoji: '🐸', label: 'Frog', from: '#86efac', to: '#15803d' },
  { id: 'koala', emoji: '🐨', label: 'Koala', from: '#cbd5e1', to: '#64748b' },
  { id: 'penguin', emoji: '🐧', label: 'Penguin', from: '#7dd3fc', to: '#1d4ed8' },
  { id: 'lion', emoji: '🦁', label: 'Lion', from: '#fcd34d', to: '#b45309' },
  { id: 'monkey', emoji: '🐵', label: 'Monkey', from: '#d6a77a', to: '#7c4a1e' },
  { id: 'dragon', emoji: '🐲', label: 'Dragon', from: '#4ade80', to: '#0f766e' },
  { id: 'robot', emoji: '🤖', label: 'Robot', from: '#67e8f9', to: '#0e7490' },
  { id: 'alien', emoji: '👽', label: 'Alien', from: '#bef264', to: '#4d7c0f' },
  { id: 'cat', emoji: '🐱', label: 'Cat', from: '#fda4af', to: '#e11d48' },
  { id: 'dog', emoji: '🐶', label: 'Dog', from: '#fdba74', to: '#9a3412' },
  { id: 'bear', emoji: '🐻', label: 'Bear', from: '#c08457', to: '#5b3415' },
  { id: 'rabbit', emoji: '🐰', label: 'Rabbit', from: '#f9a8d4', to: '#a21caf' },
  { id: 'whale', emoji: '🐳', label: 'Whale', from: '#60a5fa', to: '#1e3a8a' },
  { id: 'dino', emoji: '🦖', label: 'Dino', from: '#a3e635', to: '#166534' },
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

export const TEAMS: readonly { id: number; name: string; color: string; emoji: string }[] = [
  { id: 1, name: 'Blue Comets', color: 'var(--color-game-sky)', emoji: '☄️' },
  { id: 2, name: 'Violet Volts', color: 'var(--color-violet)', emoji: '⚡' },
  { id: 3, name: 'Coral Crushers', color: 'var(--color-game-coral)', emoji: '🔥' },
  { id: 4, name: 'Mint Mavericks', color: 'var(--color-game-mint)', emoji: '🌿' },
]

export function teamName(team: number | null | undefined): string | null {
  if (!team) return null
  return TEAMS.find((t) => t.id === team)?.name ?? `Team ${team}`
}
