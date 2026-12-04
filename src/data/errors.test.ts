import { describe, expect, it } from 'vitest'
import { QuizRushError, errorCode, friendlyMessage, toQuizRushError } from './errors'

const GENERIC = 'Something went wrong. Please try again.'

describe('errorCode', () => {
  it('extracts snake_case codes raised by the database', () => {
    expect(errorCode('invalid_pin')).toBe('invalid_pin')
    expect(errorCode('not_session_host')).toBe('not_session_host')
    expect(errorCode('invalid_content: "prompt" is required')).toBe('invalid_content')
  })

  it('returns "unknown" for anything else', () => {
    expect(errorCode(undefined)).toBe('unknown')
    expect(errorCode('')).toBe('unknown')
    expect(errorCode('Some Random Error')).toBe('unknown')
    expect(errorCode('duplicate key value violates unique constraint')).toBe('unknown')
  })
})

describe('friendlyMessage', () => {
  it('maps known codes to player-facing copy', () => {
    expect(friendlyMessage('invalid_pin')).toMatch(/couldn't find a game/i)
    expect(friendlyMessage('cannot_vote_own')).toMatch(/own statements/i)
    expect(friendlyMessage('already_answered')).toMatch(/already answered/i)
  })

  it('passes through the detail of content validation errors', () => {
    expect(friendlyMessage('invalid_content: "prompt" must be 3 to 300 characters')).toBe(
      '"prompt" must be 3 to 300 characters',
    )
  })

  it('passes through the detail of limit errors', () => {
    expect(friendlyMessage('limit_reached: a pack can hold at most 200 questions')).toBe(
      'a pack can hold at most 200 questions',
    )
    expect(friendlyMessage('limit_reached')).toBe('Limit reached.')
  })

  it('recognises network failures', () => {
    expect(friendlyMessage('Failed to fetch')).toMatch(/network/i)
    expect(friendlyMessage('TypeError: NetworkError when attempting to fetch resource.')).toMatch(/network/i)
  })

  it('falls back to a generic message', () => {
    expect(friendlyMessage('Something exploded')).toBe(GENERIC)
  })
})

describe('toQuizRushError', () => {
  it('wraps Supabase-style errors with code + friendly message', () => {
    const err = toQuizRushError({ message: 'already_answered', code: '23505' })
    expect(err).toBeInstanceOf(QuizRushError)
    expect(err.code).toBe('already_answered')
    expect(err.message).toBe(friendlyMessage('already_answered'))
  })

  it('returns QuizRushError instances unchanged', () => {
    const original = new QuizRushError('time_up')
    expect(toQuizRushError(original)).toBe(original)
    expect(original.message).toBe("Time's up!")
  })

  it('handles non-object throws', () => {
    expect(toQuizRushError(42).code).toBe('unknown')
    expect(toQuizRushError(new Error('Boom!')).message).toBe(GENERIC)
  })
})
