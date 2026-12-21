import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import AuthLayout, { FormError } from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authErrorMessage, useAuth } from "@/app/AuthProvider"

export default function ResetPassword() {
  const { updatePassword, user, loading } = useAuth()
  const nav = useNavigate()
  const [pw, setPw] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 8) return setError("Password must be at least 8 characters.")
    setBusy(true)
    try { await updatePassword(pw); nav("/", { replace: true }) } catch (err) { setError(authErrorMessage(err)) } finally { setBusy(false) }
  }
  return (
    <AuthLayout title="Choose a new password">
      {!loading && !user ? <FormError message="This reset link is invalid or has expired. Request a new one." /> : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div><Label htmlFor="pw">New password</Label><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <FormError message={error} />
          <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
        </form>
      )}
    </AuthLayout>
  )
}
