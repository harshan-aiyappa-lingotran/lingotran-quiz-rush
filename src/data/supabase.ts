import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** True when the app has been configured with a Supabase project. */
export const isSupabaseConfigured = Boolean(url && key)

/**
 * Single browser client. Uses the *publishable* key only — the service-role
 * key must never reach frontend code. All access control is enforced in the
 * database (RLS + SECURITY DEFINER RPCs).
 */
export const supabase: SupabaseClient = createClient(
  url ?? 'http://localhost:54321',
  key ?? 'missing-publishable-key',
  {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    realtime: { params: { eventsPerSecond: 20 } },
  },
)
