import type { ReactNode } from "react"
import { Link, Navigate } from "react-router-dom"
import { useAuth } from "@/app/AuthProvider"
import { Spinner, Notice } from "./states"
import { Button } from "@/components/ui/button"
import PageHeader from "./PageHeader"

/** Requires a signed-in account. If Supabase is not configured yet, the app runs in clearly-labelled local mode. */
export function RequireAccount({ children, feature }: { children: ReactNode; feature: string }) {
  const { user, loading, configured } = useAuth()
  if (loading) return <Spinner />
  if (!configured) {
    return (
      <>
        <div className="mx-auto max-w-3xl px-4 pt-3">
          <Notice tone="warn">Local mode: accounts are not configured, so {feature} is saved on this device only.</Notice>
        </div>
        {children}
      </>
    )
  }
  if (!user) {
    return (
      <>
        <PageHeader title="Account required" back={false} />
        <div className="mx-auto flex max-w-sm flex-col items-center gap-4 p-8 text-center">
          <p className="font-medium">Sign in to use {feature}</p>
          <p className="text-sm text-muted-foreground">
            Your progress is saved to your account and synchronised across devices. Reading the Quran never needs an account.
          </p>
          <Button asChild className="w-full"><Link to="/login">Sign in</Link></Button>
          <Button asChild variant="outline" className="w-full"><Link to="/signup">Create account</Link></Button>
          <Button asChild variant="ghost" className="w-full"><Link to="/quran">Continue reading as guest</Link></Button>
        </div>
      </>
    )
  }
  return <>{children}</>
}

const ONBOARDED = "qh-onboarded"
export const markOnboarded = () => localStorage.setItem(ONBOARDED, "1")

export function FirstRunGate({ children }: { children: ReactNode }) {
  if (!localStorage.getItem(ONBOARDED)) return <Navigate to="/splash" replace />
  return <>{children}</>
}
