import type { QuestionInput } from '@/data/catalog'
import type { Engine, Question, RoundKind } from '@/data/types'

/**
 * Question editor model.
 *
 * The editor works on a flat form state (easy to bind to inputs) and converts
 * to/from the `{ kind, content, answer, explanation }` shape stored in the
 * `questions` table. Validation mirrors `private.validate_content()` in
 * supabase/migrations/20261204000200_security.sql so hosts get instant,
 * field-level feedback — the database still re-validates every write.
 */

export interface QuestionForm {
  kind: RoundKind
  // discussion
  discussionPrompt: string
  discussionExample: string
  discussionReveal: string
  // poll (Would You Rather / This or That)
  pollPrompt: string
  optionA: string
  optionB: string
  emojiA: string
  emojiB: string
  // quiz (Rapid Fire)
  quizPrompt: string
  options: string[]
  correct: number
  visual: string
  // lie (Two Truths and a Lie)
  statements: string[]
  lieIndex: number
  // clues (Who Am I) + guess (Guess the Emoji)
  clues: string[]
  emojis: string
  hint: string
  category: string
  answer: string
  /** comma separated aliases */
  accept: string
  // shared
  explanation: string
}

export type FormErrors = Partial<Record<string, string>>

export const LIMITS = {
  discussionPrompt: [3, 400],
  discussionExample: [0, 400],
  discussionReveal: [0, 400],
  pollPrompt: [0, 160],
  pollOption: [1, 120],
  pollEmoji: [0, 16],
  quizPrompt: [3, 300],
  quizOption: [1, 100],
  quizOptions: [2, 4],
  visual: [0, 60],
  statement: [3, 160],
  clue: [3, 200],
  clues: [2, 6],
  emojis: [1, 60],
  category: [0, 40],
  hint: [0, 120],
  answer: [1, 80],
  alias: [1, 80],
  aliases: [0, 10],
  explanation: [0, 400],
} as const

/** Character count matching Postgres char_length() (code points, not UTF-16 units). */
export function charLength(value: string): number {
  return [...value.trim()].length
}

export function emptyForm(engine: Engine): QuestionForm {
  return {
    kind: 'question',
    discussionPrompt: '',
    discussionExample: '',
    discussionReveal: '',
    pollPrompt: '',
    optionA: '',
    optionB: '',
    emojiA: '',
    emojiB: '',
    quizPrompt: '',
    options: engine === 'quiz' ? ['', '', '', ''] : ['', ''],
    correct: 0,
    visual: '',
    statements: ['', '', ''],
    lieIndex: 2,
    clues: ['', '', ''],
    emojis: '',
    hint: '',
    category: '',
    answer: '',
    accept: '',
    explanation: '',
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : '')) : [])

export function formFromQuestion(engine: Engine, q: Question): QuestionForm {
  const f = emptyForm(engine)
  const c = q.content ?? {}
  const a = q.answer ?? {}
  f.kind = q.kind
  f.explanation = q.explanation ?? ''

  if (q.kind === 'discussion') {
    f.discussionPrompt = str(c.prompt)
    f.discussionExample = str(c.example)
    f.discussionReveal = str(a.reveal)
    return f
  }

  switch (engine) {
    case 'poll':
      f.pollPrompt = str(c.prompt)
      f.optionA = str(c.option_a)
      f.optionB = str(c.option_b)
      f.emojiA = str(c.emoji_a)
      f.emojiB = str(c.emoji_b)
      break
    case 'quiz': {
      f.quizPrompt = str(c.prompt)
      const opts = strArray(c.options)
      f.options = opts.length >= 2 ? opts : ['', '']
      f.correct = typeof a.correct === 'number' ? a.correct : 0
      f.visual = str(c.visual)
      break
    }
    case 'lie': {
      const s = strArray(c.statements)
      f.statements = [s[0] ?? '', s[1] ?? '', s[2] ?? '']
      f.lieIndex = typeof a.lie_index === 'number' ? a.lie_index : 2
      break
    }
    case 'clues': {
      const cl = strArray(c.clues)
      f.clues = cl.length >= 2 ? cl : ['', '']
      f.category = str(c.category)
      f.answer = str(a.answer)
      f.accept = (a.accept ?? []).join(', ')
      break
    }
    case 'guess':
      f.emojis = str(c.emojis)
      f.category = str(c.category)
      f.hint = str(c.hint)
      f.answer = str(a.answer)
      f.accept = (a.accept ?? []).join(', ')
      break
  }
  return f
}

export function parseAliases(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(',')) {
    const v = part.trim()
    if (!v || seen.has(v.toLowerCase())) continue
    seen.add(v.toLowerCase())
    out.push(v)
  }
  return out
}

function checkText(errors: FormErrors, key: string, value: string, [min, max]: readonly [number, number], label: string) {
  const n = charLength(value)
  if (min > 0 && n < min) {
    errors[key] = min === 1 ? `${label} is required` : `${label} needs at least ${min} characters`
  } else if (n > max) {
    errors[key] = `${label} must be at most ${max} characters`
  }
}

/** Returns field errors keyed by form field (array items as `options.2`, `clues.0`, `statements.1`). */
export function validateForm(engine: Engine, f: QuestionForm): FormErrors {
  const e: FormErrors = {}

  if (f.kind === 'discussion') {
    checkText(e, 'discussionPrompt', f.discussionPrompt, LIMITS.discussionPrompt, 'Prompt')
    checkText(e, 'discussionExample', f.discussionExample, LIMITS.discussionExample, 'Example')
    checkText(e, 'discussionReveal', f.discussionReveal, LIMITS.discussionReveal, 'Reveal')
    return e
  }

  checkText(e, 'explanation', f.explanation, LIMITS.explanation, 'Explanation')

  switch (engine) {
    case 'poll':
      checkText(e, 'pollPrompt', f.pollPrompt, LIMITS.pollPrompt, 'Prompt')
      checkText(e, 'optionA', f.optionA, LIMITS.pollOption, 'Option A')
      checkText(e, 'optionB', f.optionB, LIMITS.pollOption, 'Option B')
      checkText(e, 'emojiA', f.emojiA, LIMITS.pollEmoji, 'Emoji A')
      checkText(e, 'emojiB', f.emojiB, LIMITS.pollEmoji, 'Emoji B')
      if (!e.optionA && !e.optionB && f.optionA.trim().toLowerCase() === f.optionB.trim().toLowerCase()) {
        e.optionB = 'Options must be different'
      }
      break
    case 'quiz': {
      checkText(e, 'quizPrompt', f.quizPrompt, LIMITS.quizPrompt, 'Question')
      checkText(e, 'visual', f.visual, LIMITS.visual, 'Visual')
      const [minO, maxO] = LIMITS.quizOptions
      if (f.options.length < minO || f.options.length > maxO) {
        e.options = `Use ${minO} to ${maxO} options`
      }
      f.options.forEach((o, i) => checkText(e, `options.${i}`, o, LIMITS.quizOption, `Option ${String.fromCharCode(65 + i)}`))
      if (f.correct < 0 || f.correct >= f.options.length) e.correct = 'Pick the correct option'
      break
    }
    case 'lie':
      f.statements.forEach((s, i) => checkText(e, `statements.${i}`, s, LIMITS.statement, `Statement ${i + 1}`))
      if (f.lieIndex < 0 || f.lieIndex > 2) e.lieIndex = 'Pick which statement is the lie'
      if (new Set(f.statements.map((s) => s.trim().toLowerCase())).size < 3 && !Object.keys(e).some((k) => k.startsWith('statements.'))) {
        e.statements = 'Statements must be different'
      }
      break
    case 'clues': {
      checkText(e, 'category', f.category, LIMITS.category, 'Category')
      const [minC, maxC] = LIMITS.clues
      if (f.clues.length < minC || f.clues.length > maxC) e.clues = `Use ${minC} to ${maxC} clues`
      f.clues.forEach((c, i) => checkText(e, `clues.${i}`, c, LIMITS.clue, `Clue ${i + 1}`))
      checkText(e, 'answer', f.answer, LIMITS.answer, 'Answer')
      checkAliases(e, f.accept)
      break
    }
    case 'guess':
      checkText(e, 'emojis', f.emojis, LIMITS.emojis, 'Emoji')
      checkText(e, 'category', f.category, LIMITS.category, 'Category')
      checkText(e, 'hint', f.hint, LIMITS.hint, 'Hint')
      checkText(e, 'answer', f.answer, LIMITS.answer, 'Answer')
      checkAliases(e, f.accept)
      break
  }
  return e
}

function checkAliases(e: FormErrors, raw: string) {
  const aliases = parseAliases(raw)
  if (aliases.length > LIMITS.aliases[1]) e.accept = `At most ${LIMITS.aliases[1]} alternative answers`
  else if (aliases.some((a) => charLength(a) > LIMITS.alias[1])) e.accept = `Each alternative must be at most ${LIMITS.alias[1]} characters`
}

/** Adds `key: value` only when the trimmed value is non-empty (optional fields are omitted, not empty). */
function optional(target: Record<string, unknown>, key: string, value: string) {
  const v = value.trim()
  if (v) target[key] = v
}

export function formToInput(engine: Engine, f: QuestionForm): QuestionInput {
  if (f.kind === 'discussion') {
    const content: Record<string, unknown> = { prompt: f.discussionPrompt.trim() }
    optional(content, 'example', f.discussionExample)
    const answer: Record<string, unknown> = {}
    optional(answer, 'reveal', f.discussionReveal)
    return { kind: 'discussion', content, answer, explanation: null }
  }

  const explanation = f.explanation.trim() || null
  const content: Record<string, unknown> = {}
  const answer: Record<string, unknown> = {}

  switch (engine) {
    case 'poll':
      optional(content, 'prompt', f.pollPrompt)
      content.option_a = f.optionA.trim()
      content.option_b = f.optionB.trim()
      optional(content, 'emoji_a', f.emojiA)
      optional(content, 'emoji_b', f.emojiB)
      break
    case 'quiz':
      content.prompt = f.quizPrompt.trim()
      content.options = f.options.map((o) => o.trim())
      optional(content, 'visual', f.visual)
      answer.correct = f.correct
      break
    case 'lie':
      content.statements = f.statements.map((s) => s.trim())
      answer.lie_index = f.lieIndex
      break
    case 'clues': {
      optional(content, 'category', f.category)
      content.clues = f.clues.map((c) => c.trim())
      answer.answer = f.answer.trim()
      const aliases = parseAliases(f.accept)
      if (aliases.length) answer.accept = aliases
      break
    }
    case 'guess': {
      content.emojis = f.emojis.trim()
      optional(content, 'category', f.category)
      optional(content, 'hint', f.hint)
      answer.answer = f.answer.trim()
      const aliases = parseAliases(f.accept)
      if (aliases.length) answer.accept = aliases
      break
    }
  }
  return { kind: 'question', content, answer, explanation }
}

export interface QuestionPreview {
  title: string
  details: string[]
  answer: string | null
  visual?: string
}

/** Human-readable summary for question lists (hosts may see answer keys). */
export function previewQuestion(engine: Engine, q: Question): QuestionPreview {
  const c = q.content ?? {}
  const a = q.answer ?? {}
  if (q.kind === 'discussion') {
    return {
      title: str(c.prompt),
      details: str(c.example) ? [str(c.example)] : [],
      answer: str(a.reveal) ? `Reveal: ${str(a.reveal)}` : null,
    }
  }
  switch (engine) {
    case 'poll':
      return {
        title: str(c.prompt) || `${str(c.option_a)} or ${str(c.option_b)}?`,
        details: [
          `A: ${[str(c.emoji_a), str(c.option_a)].filter(Boolean).join(' ')}`,
          `B: ${[str(c.emoji_b), str(c.option_b)].filter(Boolean).join(' ')}`,
        ],
        answer: null,
      }
    case 'quiz': {
      const opts = strArray(c.options)
      const correct = typeof a.correct === 'number' ? a.correct : -1
      return {
        title: str(c.prompt),
        visual: str(c.visual) || undefined,
        details: opts.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`),
        answer: correct >= 0 && opts[correct] !== undefined ? `${String.fromCharCode(65 + correct)}. ${opts[correct]}` : null,
      }
    }
    case 'lie': {
      const s = strArray(c.statements)
      const lie = typeof a.lie_index === 'number' ? a.lie_index : -1
      return {
        title: 'Two truths and a lie',
        details: s.map((x, i) => `${i + 1}. ${x}`),
        answer: lie >= 0 ? `Lie: #${lie + 1}${s[lie] ? ` — ${s[lie]}` : ''}` : null,
      }
    }
    case 'clues': {
      const cl = strArray(c.clues)
      return {
        title: str(c.category) ? `Who am I? · ${str(c.category)}` : 'Who am I?',
        details: cl.map((x, i) => `Clue ${i + 1}: ${x}`),
        answer: answerLine(a.answer, a.accept),
      }
    }
    case 'guess':
      return {
        title: str(c.hint) || str(c.category) || 'Guess the emoji',
        visual: str(c.emojis),
        details: str(c.category) && str(c.hint) ? [str(c.category)] : [],
        answer: answerLine(a.answer, a.accept),
      }
  }
}

function answerLine(answer: unknown, accept: string[] | undefined): string | null {
  const main = str(answer)
  if (!main) return null
  return accept && accept.length ? `${main} (also: ${accept.join(', ')})` : main
}

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'mixed'] as const
export const COVER_EMOJIS = ['🎲', '🎉', '🧠', '💼', '🎓', '🌍', '🎭', '⚡', '🔥', '🕵️', '😜', '🎬', '💬', '🧩', '🚀', '🍕'] as const

export interface PackForm {
  mode_id: string
  title: string
  description: string
  category: string
  difficulty: (typeof DIFFICULTIES)[number]
  cover_emoji: string
}

export function validatePackForm(p: PackForm): FormErrors {
  const e: FormErrors = {}
  if (!p.mode_id) e.mode_id = 'Choose a game mode'
  checkText(e, 'title', p.title, [2, 80], 'Title')
  checkText(e, 'description', p.description, [0, 280], 'Description')
  checkText(e, 'category', p.category, [1, 40], 'Category')
  if (charLength(p.cover_emoji) > 16) e.cover_emoji = 'Use a short emoji'
  return e
}

/** Next position for a new question in a pack. */
export function nextPosition(questions: Pick<Question, 'position'>[]): number {
  return questions.reduce((max, q) => Math.max(max, q.position), 0) + 1
}
