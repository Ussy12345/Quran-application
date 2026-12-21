import type { ReactNode } from "react"
import Logo from "@/components/shared/Logo"
import { usePrefs } from "@/app/prefs"

export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const { t } = usePrefs()
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <Logo size={64} />
        <p className="mt-2 text-xl font-semibold text-primary">{t("appName")}</p>
        <h1 className="mt-6 text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{message}</p>
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
