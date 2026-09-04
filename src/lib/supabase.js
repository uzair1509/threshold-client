import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
}

export const sb = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

// ---------------------------------------------------------------
// Auth
// Reference data (papers, boundaries) reads fine while logged out.
// Anything user-scoped needs a session, because RLS checks auth.uid().
// ---------------------------------------------------------------

/**
 * Returns { user, session } — session is null until the student clicks
 * the confirmation link (this project requires email confirmation), even
 * though a user record already exists. Callers must branch on `session`,
 * not `user`, to know whether signUp actually left them signed in.
 */
export async function signUp(email, password, displayName) {
  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } },
  })
  if (error) throw error
  return { user: data.user, session: data.session }
}

export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data.user
}

export async function signOut() {
  const { error } = await sb.auth.signOut()
  if (error) throw error
}

export async function getUser() {
  const { data, error } = await sb.auth.getUser()
  if (error) return null
  return data.user
}

/**
 * Subscribe to auth changes. Returns an unsubscribe function.
 * Use this in a top-level React effect so the whole app knows
 * whether there is a session.
 */
export function onAuthChange(callback) {
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null)
  })
  return () => data.subscription.unsubscribe()
}
