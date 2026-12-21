import { createClient } from "@supabase/supabase-js"
import { env } from "./env"

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey)

/** null when env vars are missing: the app still works in guest/offline mode. */
export const supabase = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null
