import {
  ArrowLeftRight,
  Scale,
  SmilePlus,
  UserSearch,
  VenetianMask,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Engine } from '@/data/types'

/**
 * Presentation registry for game modes. Game *rules* live in the database
 * (game_modes row + engine scoring); this file only describes how a mode
 * looks. A new mode that reuses an engine needs one entry here and one row
 * in game_modes.
 */
export interface ModeVisual {
  id: string
  engine: Engine
  icon: LucideIcon
  emoji: string
  /** Tailwind gradient classes for cards / heroes */
  gradient: string
  /** CSS colour for accents */
  accent: string
  howToPlay: string[]
  bestFor: string[]
}

export const MODE_VISUALS: Record<string, ModeVisual> = {
  'would-you-rather': {
    id: 'would-you-rather',
    engine: 'poll',
    icon: Scale,
    emoji: '🤔',
    gradient: 'from-violet via-game-pink to-game-coral',
    accent: 'var(--color-violet)',
    howToPlay: [
      'Two dilemmas appear on screen.',
      'Everyone votes A or B on their phone.',
      'Watch the room split live, then talk about it.',
    ],
    bestFor: ['Team building', 'Warm-ups', 'Discussion starters'],
  },
  'this-or-that': {
    id: 'this-or-that',
    engine: 'poll',
    icon: ArrowLeftRight,
    emoji: '⚡',
    gradient: 'from-game-sky via-electric to-violet',
    accent: 'var(--color-game-sky)',
    howToPlay: ['Quick A/B choices against a short timer.', 'Go with your gut!', 'See what your group has in common.'],
    bestFor: ['Energisers', 'Getting to know you', 'Big groups'],
  },
  'two-truths-and-a-lie': {
    id: 'two-truths-and-a-lie',
    engine: 'lie',
    icon: VenetianMask,
    emoji: '🎭',
    gradient: 'from-game-amber via-game-coral to-game-pink',
    accent: 'var(--color-game-amber)',
    howToPlay: [
      'Everyone writes two truths and one lie about themselves.',
      'Statements are shown anonymously — vote for the lie.',
      'The author is revealed. Fool the room to win the challenge!',
    ],
    bestFor: ['New teams', 'Workshops', 'Classrooms'],
  },
  'rapid-fire': {
    id: 'rapid-fire',
    engine: 'quiz',
    icon: Zap,
    emoji: '🔥',
    gradient: 'from-electric via-violet to-game-pink',
    accent: 'var(--color-electric)',
    howToPlay: [
      'A question with up to four options appears.',
      'Tap your answer before the timer runs out.',
      'Correct answers score — faster answers score more.',
    ],
    bestFor: ['Friendly competition', 'Trivia', 'Learning recap'],
  },
  'who-am-i': {
    id: 'who-am-i',
    engine: 'clues',
    icon: UserSearch,
    emoji: '🕵️',
    gradient: 'from-game-mint via-game-sky to-electric',
    accent: 'var(--color-game-mint)',
    howToPlay: [
      'Clues unlock one by one.',
      'Type your guess — you have a few tries.',
      'Guess with fewer clues for a bigger bonus.',
    ],
    bestFor: ['Classrooms', 'Mystery fans', 'Small groups'],
  },
  'guess-the-emoji': {
    id: 'guess-the-emoji',
    engine: 'guess',
    icon: SmilePlus,
    emoji: '😜',
    gradient: 'from-game-lime via-game-amber to-game-coral',
    accent: 'var(--color-game-amber)',
    howToPlay: [
      'A string of emoji hides a movie, idiom or phrase.',
      'Type what you think it is.',
      'Small typos are forgiven — speed earns a bonus.',
    ],
    bestFor: ['Language learners', 'Parties', 'Remote teams'],
  },
}

const FALLBACK: ModeVisual = { ...MODE_VISUALS['rapid-fire']!, id: 'unknown' }

export function modeVisual(modeId: string | null | undefined): ModeVisual {
  return MODE_VISUALS[modeId ?? ''] ?? FALLBACK
}

export const ENGINE_LABEL: Record<Engine, string> = {
  poll: 'Group vote',
  lie: 'Spot the lie',
  quiz: 'Multiple choice',
  clues: 'Progressive clues',
  guess: 'Text guess',
}

/** Answer tile palette (A–D). */
export const ANSWER_COLORS = [
  { bg: 'bg-game-coral', ring: 'ring-game-coral', text: 'text-game-coral', label: 'A' },
  { bg: 'bg-game-sky', ring: 'ring-game-sky', text: 'text-game-sky', label: 'B' },
  { bg: 'bg-game-amber', ring: 'ring-game-amber', text: 'text-game-amber', label: 'C' },
  { bg: 'bg-game-mint', ring: 'ring-game-mint', text: 'text-game-mint', label: 'D' },
] as const

/**
 * Static copy of the built-in catalogue (mirrors the seed migration) used as
 * placeholder data on public pages before / without a database round trip.
 */
export const BUILT_IN_MODES: import('@/data/types').GameMode[] = [
  { id: 'would-you-rather', name: 'Would You Rather?', tagline: 'Two choices. One room. Endless debate.', description: 'Players pick between two dilemmas and watch the room split in real time. No right answers — just great conversations.', engine: 'poll', priority: 1, default_settings: {}, is_enabled: true, sort_order: 1 },
  { id: 'this-or-that', name: 'This or That', tagline: 'Fast picks. Instant vibes.', description: 'Rapid-fire A/B choices with a ticking clock. Discover what your group has in common in seconds.', engine: 'poll', priority: 1, default_settings: {}, is_enabled: true, sort_order: 2 },
  { id: 'two-truths-and-a-lie', name: 'Two Truths and a Lie', tagline: 'Spot the fib. Fool your friends.', description: 'Everyone writes three statements about themselves — one is a lie. The room votes, then the truth comes out.', engine: 'lie', priority: 1, default_settings: {}, is_enabled: true, sort_order: 3 },
  { id: 'rapid-fire', name: 'Rapid Fire', tagline: 'Think fast. Score big.', description: 'Multiple-choice questions against the clock. Correct answers score, quick answers score more.', engine: 'quiz', priority: 1, default_settings: {}, is_enabled: true, sort_order: 4 },
  { id: 'who-am-i', name: 'Who Am I?', tagline: 'Clue by clue, crack the identity.', description: 'Clues unlock one at a time. Guess early for bonus points — but you only get a few tries.', engine: 'clues', priority: 2, default_settings: {}, is_enabled: true, sort_order: 5 },
  { id: 'guess-the-emoji', name: 'Guess the Emoji', tagline: 'Decode the emoji. Type the answer.', description: 'A string of emoji hides a movie, phrase or idiom. Type your guess — speed earns bonus points.', engine: 'guess', priority: 2, default_settings: {}, is_enabled: true, sort_order: 6 },
]
