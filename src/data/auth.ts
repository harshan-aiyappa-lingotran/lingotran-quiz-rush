import { supabase } from './supabase'
import { QuizRushError } from './errors'

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new QuizRushError('auth', error.message)
  return data
}

export async function signUpWithPassword(email: string, password: string, displayName: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${window.location.origin}/dashboard`,
    },
  })
  if (error) throw new QuizRushError('auth', error.message)
  return data
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  })
  if (error) throw new QuizRushError('auth', error.message)
}

export async function signOut() {
  await supabase.auth.signOut()
}

export async function getProfile(userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, organization')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new QuizRushError('profile', error.message)
  return data as { id: string; display_name: string | null; organization: string | null } | null
}
