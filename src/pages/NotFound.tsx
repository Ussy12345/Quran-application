import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { usePrefs } from "@/app/prefs"

export default function NotFound() {
  const { t } = usePrefs()
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-semibold text-gold">404</p>
      <h1 className="text-xl font-semibold">{t("notFound")}</h1>
      <p className="text-sm text-muted-foreground">The page you opened does not exist or has moved.</p>
      <Button asChild><Link to="/">{t("home")}</Link></Button>
    </div>
  )
}
