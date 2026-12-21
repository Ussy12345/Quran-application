import { Link } from "react-router-dom"
import AuthLayout from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { usePrefs } from "@/app/prefs"

export default function Welcome() {
  const { t } = usePrefs()
  return (
    <AuthLayout title="Welcome" subtitle="Sign in to keep your progress safe and synchronised.">
      <div className="flex flex-col gap-3">
        <Button asChild size="lg"><Link to="/login">{t("signIn")}</Link></Button>
        <Button asChild size="lg" variant="outline"><Link to="/signup">{t("signUp")}</Link></Button>
        <Button asChild variant="ghost"><Link to="/">{t("continueAsGuest")}</Link></Button>
      </div>
    </AuthLayout>
  )
}
