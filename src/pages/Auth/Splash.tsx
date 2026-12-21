import { Link, useNavigate } from "react-router-dom"
import Logo from "@/components/shared/Logo"
import { Button } from "@/components/ui/button"
import { markOnboarded } from "@/components/shared/Guards"
import { usePrefs } from "@/app/prefs"

export default function Splash() {
  const nav = useNavigate()
  const { t } = usePrefs()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-between bg-brand px-8 py-14 text-center text-ivory">
      <span />
      <div className="flex flex-col items-center gap-4">
        <Logo size={112} />
        <h1 className="text-4xl font-semibold tracking-tight">{t("appName")}</h1>
        <p className="text-gold">{t("tagline")}</p>
        <p className="mt-6 max-w-xs text-lg">Your Quran companion for reading, memorizing and revising.</p>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-3">
        <Button asChild variant="gold" size="lg"><Link to="/onboarding">Get started</Link></Button>
        <button className="py-2 text-sm text-ivory/80 underline-offset-4 hover:underline"
          onClick={() => { markOnboarded(); nav("/", { replace: true }) }}>
          Skip
        </button>
      </div>
    </div>
  )
}
