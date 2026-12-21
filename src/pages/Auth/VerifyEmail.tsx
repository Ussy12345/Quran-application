import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { MailCheck } from "lucide-react"
import AuthLayout, { FormError } from "./AuthLayout"
import { Button } from "@/components/ui/button"
import { authErrorMessage, useAuth } from "@/app/AuthProvider"

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const email = params.get("email") ?? ""
  const { resendVerification } = useAuth()
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  return (
    <AuthLayout title="Check your email" subtitle={email ? `We sent a verification link to ${email}.` : "We sent you a verification link."}>
      <div className="flex flex-col items-center gap-4">
        <MailCheck className="size-12 text-primary" />
        <p className="text-center text-sm text-muted-foreground">Open the link to verify your address, then sign in.</p>
        {msg && <p className="text-sm">{msg}</p>}
        <FormError message={err} />
        {email && <Button variant="outline" onClick={() => { setErr(null); resendVerification(email).then(() => setMsg("Verification email sent again.")).catch((e) => setErr(authErrorMessage(e))) }}>Resend email</Button>}
        <Button asChild><Link to="/login">Go to sign in</Link></Button>
      </div>
    </AuthLayout>
  )
}
