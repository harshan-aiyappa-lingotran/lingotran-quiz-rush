// Client-side validation that mirrors the database rules, so players get
// instant feedback. The database re-validates everything — never trust this
// alone.

export const PIN_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin)
}

const NICKNAME_FORBIDDEN = /[<>{}[\]\\/@#$%^&*=+|~`"]/
const BLOCKED =
  /(fuck|shit|bitch|cunt|nigg|fag|rape|nazi|whore|slut|dick|pussy|asshole|bastard|chutiya|madarchod|bhenchod)/

/** Returns the cleaned nickname, or an error message. */
export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  // eslint-disable-next-line no-control-regex
  const value = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  const length = [...value].length
  if (length < 2) return { ok: false, error: 'At least 2 characters' }
  if (length > 20) return { ok: false, error: 'At most 20 characters' }
  if (NICKNAME_FORBIDDEN.test(value)) return { ok: false, error: 'No special symbols like < > @ # $' }
  if (!/[\p{L}\p{N}]/u.test(value)) return { ok: false, error: 'Include at least one letter or number' }
  const flat = value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (BLOCKED.test(flat)) return { ok: false, error: "Let's keep it friendly — try another name" }
  return { ok: true, value }
}

export function validateStatements(statements: string[]): string | null {
  if (statements.length !== 3) return 'Write exactly three statements'
  const cleaned = statements.map((s) => s.trim())
  if (cleaned.some((s) => s.length < 3)) return 'Each statement needs at least 3 characters'
  if (cleaned.some((s) => s.length > 160)) return 'Keep each statement under 160 characters'
  if (new Set(cleaned.map((s) => s.toLowerCase())).size < 3) return 'Statements must be different'
  return null
}

/** Mirrors private.normalize_answer() — used for hints only; scoring is server-side. */
export function normalizeAnswer(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
    .trim()
}
