import { useRef, useState, type ReactNode } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Bell, ChevronRight, CreditCard, Download, Globe, HelpCircle, Lock, LogOut, Settings as Cog, User } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/app/AuthProvider"
import { usePrefs } from "@/app/prefs"
import { useAsync } from "@/hooks/useAsync"
import { supabase } from "@/lib/supabase"

interface ProfileRow { id: string; username: string | null; display_name: string | null; avatar_url: string | null }

function Row({ to, icon, label, value }: { to: string; icon: ReactNode; label: string; value?: string }) {
  return (
    <li><Link to={to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-secondary">
      <span className="text-primary">{icon}</span><span className="flex-1 text-sm">{label}</span>
      {value && <span className="text-xs text-muted-foreground">{value}</span>}
      <ChevronRight className="size-4 text-muted-foreground rtl-flip" />
    </Link></li>
  )
}

export default function Profile() {
  const { user, signOut, configured } = useAuth()
  const { t, prefs } = usePrefs()
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const prof = useAsync<ProfileRow | null>(async () => {
    if (!supabase || !user) return null
    const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle()
    if (error) throw new Error(error.message)
    return data as ProfileRow | null
  }, [user?.id])
  const [name, setName] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function saveName() {
    if (!supabase || !user || name === null) return
    setErr(null); setMsg(null)
    const { error } = await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", user.id)
    if (error) return setErr(error.message)
    await supabase.auth.updateUser({ data: { display_name: name.trim() } })
    setMsg("Saved."); prof.reload()
  }

  async function upload(file: File) {
    if (!supabase || !user) return
    setErr(null); setMsg(null)
    if (!file.type.startsWith("image/") || file.size > 2_000_000) return setErr("Choose an image under 2 MB.")
    const path = `${user.id}/avatar`
    const up = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type })
    if (up.error) return setErr(up.error.message)
    const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`
    const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", user.id)
    if (error) return setErr(error.message)
    prof.reload()
  }

  const display = prof.data?.display_name ?? (user?.user_metadata?.display_name as string | undefined) ?? ""

  return (
    <>
      <PageHeader title="My account" back={false} right={<Link aria-label="Settings" to="/settings" className="grid size-9 place-items-center rounded-full hover:bg-white/10"><Cog className="size-5" /></Link>} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {user ? (
          <Card className="space-y-3 p-4">
            <div className="flex items-center gap-4">
              <button onClick={() => fileRef.current?.click()} aria-label="Change profile picture" className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary">
                {prof.data?.avatar_url ? <img src={prof.data.avatar_url} alt="" className="size-full object-cover" /> : <User className="size-7 text-muted-foreground" />}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <div className="min-w-0"><p className="truncate font-semibold">{display || "Your name"}</p><p className="truncate text-sm text-muted-foreground">{user.email}</p></div>
            </div>
            <div><Label htmlFor="dn">Display name</Label><div className="flex gap-2"><Input id="dn" value={name ?? display} onChange={(e) => setName(e.target.value)} /><Button onClick={() => void saveName()} disabled={name === null || name.trim().length < 2}>Save</Button></div></div>
            {msg && <p className="text-sm text-primary">{msg}</p>}
            {(err || prof.error) && <p role="alert" className="text-sm text-destructive">{err ?? prof.error}</p>}
          </Card>
        ) : (
          <Card className="space-y-3 p-5 text-center">
            <p className="font-medium">You are using the app as a guest</p>
            <p className="text-sm text-muted-foreground">Create an account to sync bookmarks and Hifz progress across devices.</p>
            {configured ? <div className="flex justify-center gap-2"><Button asChild><Link to="/login">{t("signIn")}</Link></Button><Button asChild variant="outline"><Link to="/signup">{t("signUp")}</Link></Button></div>
              : <Notice tone="warn">Accounts are not configured. Add Supabase keys to .env.local.</Notice>}
          </Card>
        )}

        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          <Row to="/settings" icon={<Globe className="size-5" />} label={t("language")} value={prefs.lang === "ar" ? "العربية" : "English"} />
          <Row to="/downloads" icon={<Download className="size-5" />} label={t("downloads")} />
          <Row to="/privacy" icon={<Lock className="size-5" />} label={t("privacy")} />
          <Row to="/settings#notifications" icon={<Bell className="size-5" />} label="Notifications" />
          <Row to="/subscription" icon={<CreditCard className="size-5" />} label={t("subscription")} />
          <Row to="/terms" icon={<HelpCircle className="size-5" />} label={t("terms")} />
        </ul>
        {user && <Button variant="outline" className="w-full" onClick={() => void signOut().then(() => nav("/login"))}><LogOut /> {t("signOut")}</Button>}
      </div>
    </>
  )
}
