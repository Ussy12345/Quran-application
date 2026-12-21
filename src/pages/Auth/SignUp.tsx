import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import AuthLayout, { EMAIL_RE, FormError } from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authErrorMessage, useAuth } from "@/app/AuthProvider"

export default function SignUp() {
  const { signUp, signInWithProvider, configured } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (name.trim().length < 2) return setError("Enter your name.")
    if (!EMAIL_RE.test(email)) return setError("Enter a valid email address.")
    if (password.length < 8) return setError("Password must be at least 8 characters.")
    if (!agree) return setError("Please accept the Terms and Privacy Policy.")
    setBusy(true)
    try {
      const r = await signUp(email.trim(), password, name.trim())
      nav(r.needsVerification ? `/verify-email?email=${encodeURIComponent(email.trim())}` : "/", { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
    } finally { setBusy(false) }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Save your progress and sync across devices">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div><Label htmlFor="name">Name</Label><Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><Label htmlFor="email">Email address</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label htmlFor="password">Password (8+ characters)</Label><Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I agree to the <Link to="/terms" className="text-primary underline">Terms</Link> and <Link to="/privacy" className="text-primary underline">Privacy Policy</Link>.</span>
        </label>
        <FormError message={error} />
        <Button type="submit" size="lg" disabled={busy || !configured}>{busy ? "Creating…" : "Create account"}</Button>
        {!configured && <p className="text-center text-xs text-muted-foreground">Accounts need Supabase keys in .env.local.</p>}
      </form>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => void signInWithProvider("google").catch((e) => setError(authErrorMessage(e)))}>Google</Button>
        <Button variant="outline" onClick={() => void signInWithProvider("apple").catch((e) => setError(authErrorMessage(e)))}>Apple</Button>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">Already have an account? <Link className="text-primary underline" to="/login">Sign in</Link></p>
    </AuthLayout>
  )
}
