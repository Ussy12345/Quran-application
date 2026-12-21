import { useState, type FormEvent } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { Eye, EyeOff } from "lucide-react"
import AuthLayout, { EMAIL_RE, FormError } from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Notice } from "@/components/shared/states"
import { authErrorMessage, useAuth } from "@/app/AuthProvider"
import { usePrefs } from "@/app/prefs"

export default function Login() {
  const { signIn, signInWithProvider, configured } = useAuth()
  const { t } = usePrefs()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!EMAIL_RE.test(email)) return setError("Enter a valid email address.")
    if (password.length < 8) return setError("Password must be at least 8 characters.")
    setBusy(true)
    try {
      await signIn(email.trim(), password)
      nav(loc.state?.from ?? "/", { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
    } finally { setBusy(false) }
  }
  async function oauth(p: "google" | "apple") {
    setError(null)
    try { await signInWithProvider(p) } catch (err) { setError(authErrorMessage(err)) }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to continue your journey">
      {!configured && <div className="mb-4"><Notice tone="warn">Accounts are not configured yet. Add your Supabase keys to .env.local.</Notice></div>}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <Label htmlFor="email">{t("email")}</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="password">{t("password")}</Label>
          <div className="relative">
            <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}
              className="absolute inset-y-0 end-3 text-muted-foreground">{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
          </div>
        </div>
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Signing in…" : t("signIn")}</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or continue with<span className="h-px flex-1 bg-border" /></div>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => void oauth("google")}>Google</Button>
        <Button variant="outline" onClick={() => void oauth("apple")}>Apple</Button>
      </div>
      <p className="mt-6 text-center text-sm"><Link className="text-primary underline" to="/forgot-password">{t("forgotPassword")}</Link></p>
      <p className="mt-2 text-center text-sm text-muted-foreground">Don’t have an account? <Link className="text-primary underline" to="/signup">Sign up</Link></p>
      <p className="mt-2 text-center text-sm"><Link className="text-muted-foreground underline" to="/">{t("continueAsGuest")}</Link></p>
    </AuthLayout>
  )
}
