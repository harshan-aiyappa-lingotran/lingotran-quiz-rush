/**
 * Maps server error codes (raised by the RPCs) to friendly, player-facing
 * messages. Unknown errors fall back to a generic message.
 */
const MESSAGES: Record<string, string> = {
  invalid_pin: "We couldn't find a game with that PIN. Check the code and try again.",
  session_expired: 'This game has expired. Ask your host for a new PIN.',
  game_already_started: 'This game has already started and is not accepting new players.',
  session_full: 'This game is full.',
  invalid_nickname: 'Pick a nickname of 2–20 characters without special symbols.',
  nickname_taken: 'Someone already has that nickname — try another one.',
  rate_limited: 'Too many attempts. Please wait a minute and try again.',
  not_a_player: 'Your player session is no longer valid. Please join again.',
  player_removed: 'The host removed you from this game.',
  session_paused: 'The game is paused.',
  session_not_running: 'The game is not running right now.',
  round_not_found: 'That question no longer exists.',
  round_closed: 'Too late — this question is closed.',
  round_not_open: 'Hold on — answers open in a moment.',
  not_accepting_answers: 'No answers needed for this question — join the conversation instead!',
  time_up: "Time's up!",
  already_answered: "You've already answered this one.",
  invalid_choice: 'That is not a valid choice.',
  invalid_answer: 'That answer is not valid.',
  cannot_vote_own: "You can't vote on your own statements.",
  no_attempts_left: 'No guesses left for this question.',
  wrong_answer_type: 'That answer does not fit this game.',
  submissions_closed: 'Submissions are closed.',
  invalid_statements: 'Write three different statements (3–160 characters each).',
  not_authenticated: 'Please sign in to continue.',
  not_session_host: 'Only the host of this game can do that.',
  invalid_mode: 'That game mode is not available.',
  invalid_pack: 'That game pack is not available.',
  pack_empty: 'This pack has no questions yet. Add some first.',
  too_many_open_sessions: 'You have too many open games. End some before creating a new one.',
  pin_generation_failed: 'Could not create a room PIN. Please try again.',
  no_players: 'Wait for at least one player to join before starting.',
  no_questions: 'There is nothing to play yet — add questions or wait for submissions.',
  invalid_state: 'That action is not possible right now.',
  invalid_points: 'Bonus points are out of range.',
  already_awarded: 'This player already got a bonus for this question.',
  player_not_found: 'Player not found.',
  session_not_found: 'Game not found.',
  limit_reached: 'Limit reached.',
}

export class QuizRushError extends Error {
  readonly code: string
  constructor(code: string, message?: string) {
    super(message ?? friendlyMessage(code))
    this.code = code
    this.name = 'QuizRushError'
  }
}

/** Extracts our error code from a PostgREST / Supabase error message. */
export function errorCode(message: string | undefined | null): string {
  if (!message) return 'unknown'
  const m = message.match(/^([a-z_]+)(?::|$)/)
  return m?.[1] ?? 'unknown'
}

export function friendlyMessage(codeOrMessage: string): string {
  // These codes carry a human-readable detail after the colon (e.g. "a pack can
  // hold at most 200 questions") — show it rather than the generic text.
  const detail = /^(?:invalid_content|limit_reached):([\s\S]+)$/.exec(codeOrMessage)?.[1]?.trim()
  if (detail) return detail
  const code = errorCode(codeOrMessage)
  if (MESSAGES[code]) return MESSAGES[code]
  if (/fetch|network|Failed to fetch/i.test(codeOrMessage)) return 'Network problem — check your connection.'
  return 'Something went wrong. Please try again.'
}

export function toQuizRushError(err: unknown): QuizRushError {
  if (err instanceof QuizRushError) return err
  const message =
    typeof err === 'object' && err !== null && 'message' in err ? String((err as { message: unknown }).message) : String(err)
  return new QuizRushError(errorCode(message), friendlyMessage(message))
}
