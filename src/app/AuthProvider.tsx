import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { Session, User } from "@supabase/supabase-js"
import { isSupabaseConfigured, supabase } from "@/lib/supabase"
import { setSyncUser, syncAll } from "@/services/supabase/sync"
import { clearPersonalData, setSyncHook } from "@/services/offline/repo"
import { scheduleSync } from "@/services/supabase/sync"

interface AuthApi {
  user: User | null
  session: Session | null
  loading: boolean
  configured: boolean
  signUp: (email: string, password: string, name: string) => Promise<{ needsVerification: boolean }>
  signIn: (email: string, password: string) => Promise<void>
  signInWithProvider: (p: "google" | "apple") => Promise<void>
  resetPassword: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  resendVerification: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthApi | null>(null)
const NOT_CONFIGURED = "Cloud accounts are not configured. Add your Supabase URL and anon key to .env.local."

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null
  useEffect(() => {
    setSyncUser(userId)
    setSyncHook(userId ? scheduleSync : null)
    if (userId) void syncAll()
  }, [userId])

  const need = () => {
    if (!supabase) throw new Error(NOT_CONFIGURED)
    return supabase
  }

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    const { data, error } = await need().auth.signUp({
      email, password,
      options: { data: { display_name: name }, emailRedirectTo: window.location.origin + "/login" },
    })
    if (error) throw error
    return { needsVerification: !data.session }
  }, [])

  const api = useMemo<AuthApi>(() => ({
    user: session?.user ?? null,
    session,
    loading,
    configured: isSupabaseConfigured,
    signUp,
    signIn: async (email, password) => {
      const { error } = await need().auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    signInWithProvider: async (provider) => {
      const { error } = await need().auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin + "/" } })
      if (error) throw error
    },
    resetPassword: async (email) => {
      const { error } = await need().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/reset-password" })
      if (error) throw error
    },
    updatePassword: async (password) => {
      const { error } = await need().auth.updateUser({ password })
      if (error) throw error
    },
    resendVerification: async (email) => {
      const { error } = await need().auth.resend({ type: "signup", email })
      if (error) throw error
    },
    signOut: async () => {
      if (supabase) await supabase.auth.signOut()
      await clearPersonalData()
    },
  }), [session, loading, signUp])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthApi {
  const c = useContext(Ctx)
  if (!c) throw new Error("useAuth must be used inside AuthProvider")
  return c
}

export function authErrorMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : (e as { message?: string })?.message ?? ""
  if (/invalid login/i.test(m)) return "Email or password is incorrect."
  if (/already registered/i.test(m)) return "An account with this email already exists. Try signing in."
  if (/email not confirmed/i.test(m)) return "Please verify your email first. Check your inbox."
  if (/password should be at least/i.test(m)) return "Password must be at least 8 characters."
  if (/rate limit/i.test(m)) return "Too many attempts. Please wait a minute and try again."
  if (/failed to fetch|network/i.test(m)) return "No connection. Check your internet and try again."
  return m || "Something went wrong. Please try again."
}
