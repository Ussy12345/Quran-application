import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import AuthLayout, { EMAIL_RE, FormError } from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Notice } from "@/components/shared/states"
import { authErrorMessage, useAuth } from "@/app/AuthProvider"

export default function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!EMAIL_RE.test(email)) return setError("Enter a valid email address.")
    setBusy(true)
    try { await resetPassword(email.trim()); setSent(true) } catch (err) { setError(authErrorMessage(err)) } finally { setBusy(false) }
  }
  return (
    <AuthLayout title="Reset your password" subtitle="We’ll email you a link to choose a new one">
      {sent ? <Notice>If an account exists for {email}, a reset link is on its way.</Notice> : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div><Label htmlFor="email">Email address</Label><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <FormError message={error} />
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link className="text-primary underline" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}
