import { recordServerTime } from './clock'
import { QuizRushError, toQuizRushError } from './errors'
import { isSupabaseConfigured, supabase } from './supabase'

/**
 * Calls a Postgres RPC, normalises errors into QuizRushError and feeds any
 * `server_now` in the response into the clock synchroniser.
 */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isSupabaseConfigured) {
    throw new QuizRushError('not_configured', 'QuizRush is not connected to a database yet (missing Supabase environment variables).')
  }
  const sentAt = Date.now()
  const { data, error } = await supabase.rpc(fn, args)
  const receivedAt = Date.now()
  if (error) throw toQuizRushError(error)
  if (data && typeof data === 'object' && 'server_now' in data && typeof (data as { server_now: unknown }).server_now === 'string') {
    recordServerTime((data as { server_now: string }).server_now, sentAt, receivedAt)
  }
  return data as T
}

/** For RPCs that report failure as `{ ok: false, error }` instead of raising. */
export function assertOk<T extends { ok: boolean; error?: string }>(result: T): T {
  if (!result.ok) throw new QuizRushError(result.error ?? 'unknown')
  return result
}
