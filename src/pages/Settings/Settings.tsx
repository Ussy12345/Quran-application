import { useState } from "react"
import { useNavigate } from "react-router-dom"
import PageHeader from "@/components/shared/PageHeader"
import { Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { useAuth } from "@/app/AuthProvider"
import { usePrefs } from "@/app/prefs"
import { useScript } from "@/hooks/useScript"
import { useSigns } from "@/hooks/useSigns"
import { useLive } from "@/hooks/useLive"
import { useReciter } from "@/hooks/useReciter"
import { getDB, kvGet, clearAllLocal } from "@/services/offline/db"
import { getGoals, setGoals } from "@/services/offline/repo"
import { getSyncStatus, syncAll } from "@/services/supabase/sync"
import { supabase } from "@/lib/supabase"

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return <Card className="space-y-3 p-4"><h2 id={id} className="font-semibold">{title}</h2>{children}</Card>
}

export default function Settings() {
  const { prefs, update, t } = usePrefs()
  const { user, signOut } = useAuth()
  const nav = useNavigate()
  const { script, setScript } = useScript()
  const { hideSigns, setHideSigns } = useSigns()
  const goals = useLive(getGoals, [])
  const sync = useLive(getSyncStatus, [])
  const { reciters, selected, select } = useReciter()
  const [mic, setMic] = useState<string>("unknown")
  const [notif, setNotif] = useState<string>(typeof Notification === "undefined" ? "unsupported" : Notification.permission)
  const [busy, setBusy] = useState(false)
  const [msg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [del, setDel] = useState("")

  async function checkMic() {
    try {
      const p = await navigator.permissions?.query({ name: "microphone" as PermissionName })
      setMic(p ? p.state : "unknown")
    } catch { setMic("unknown") }
  }
  async function testMic() {
    setErr(null)
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      s.getTracks().forEach((x) => x.stop())
      setMic("granted")
    } catch { setMic("denied"); setErr("Microphone access is blocked for this site.") }
  }

  async function exportData() {
    setErr(null)
    const db = await getDB()
    const out: Record<string, unknown> = {
      exported_at: new Date().toISOString(),
      preferences: await kvGet("prefs"), goals: await kvGet("goals"), position: await kvGet("position"),
      bookmarks: await db.getAll("bookmarks"), memorization_items: await db.getAll("items"),
      revision_history: await db.getAll("revisions"), activity: await db.getAll("activity"),
      recitation_assessments: await db.getAll("recitations"),
    }
    if (supabase && user) {
      for (const tbl of ["profiles", "subscriptions", "recitation_sessions", "recitation_findings", "reading_history"]) {
        const r = await supabase.from(tbl).select("*")
        if (!r.error) out["server_" + tbl] = r.data
      }
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = "quran-hifz-ai-export.json"
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function deleteAccount() {
    if (!supabase || !user) return
    setBusy(true); setErr(null)
    const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: true } })
    if (error) { setBusy(false); return setErr("Account deletion failed: " + error.message) }
    await signOut()
    await clearAllLocal()
    nav("/welcome", { replace: true })
  }

  return (
    <>
      <PageHeader title={t("settings")} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Section title="Appearance & language">
          <label className="block text-sm">{t("language")}
            <Select value={prefs.lang} onChange={(e) => void update({ lang: e.target.value as "en" | "ar" })}><option value="en">English</option><option value="ar">العربية (Arabic)</option></Select>
          </label>
          <label className="block text-sm">{t("theme")}
            <Select value={prefs.theme} onChange={(e) => void update({ theme: e.target.value as "light" | "dark" })}><option value="light">{t("light")}</option><option value="dark">{t("dark")}</option></Select>
          </label>
          <p className="text-xs text-muted-foreground">Arabic is applied to navigation and main screens; any text not yet translated stays in English.</p>
        </Section>

        <Section title="Reading">
          <label className="block text-sm">Arabic text size
            <input type="range" min={0.8} max={1.6} step={0.1} value={prefs.arabic_font_scale} onChange={(e) => void update({ arabic_font_scale: Number(e.target.value) })} className="w-full" />
          </label>
          <p lang="ar" dir="rtl" className="quran-text text-center text-muted-foreground" style={{ fontSize: "calc(1.4rem * var(--quran-scale, 1))" }}>اللغة العربية</p>
          <label className="block text-sm">Small signs on letters
            <Select value={hideSigns ? "hide" : "show"} onChange={(e) => setHideSigns(e.target.value === "hide")}>
              <option value="show">Show them (recommended)</option>
              <option value="hide">Hide them</option>
            </Select>
          </label>
          <p className="text-xs text-muted-foreground">These tiny signs are part of the Mushaf. They mark letters that are not pronounced and some tanween rules. Hiding them makes the page cleaner but less complete, so only hide them if you already know the rules.</p>
          <label className="block text-sm">Quran script
            <Select value={script} onChange={(e) => setScript(e.target.value as "madinah" | "indopak")}>
              <option value="madinah">Madinah Mushaf (Uthmani)</option>
              <option value="indopak">Indo-Pak</option>
            </Select>
          </label>
          <p className="text-xs text-muted-foreground">Indo-Pak shows the provider’s Indo-Pak text with the Madinah page and line breaks. For the true Nastaliq look, add an Indo-Pak Quran font (see public/fonts/README-indopak.txt).</p>
          <label className="block text-sm">Preferred reciter
            <Select value={selected?.label ?? ""} onChange={(e) => void select(e.target.value)}>
              {reciters.map((r) => <option key={r.label} value={r.label} disabled={r.id === null}>{r.label}</option>)}
            </Select>
          </label>
        </Section>

        <Section title="Daily goals">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>Pages per day<Input type="number" min={1} max={20} value={goals.data?.daily_pages ?? 1} onChange={(e) => void setGoals({ daily_pages: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} /></label>
            <label>Hifz Ayahs per day<Input type="number" min={1} max={50} value={goals.data?.daily_hifz_ayahs ?? 5} onChange={(e) => void setGoals({ daily_hifz_ayahs: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} /></label>
          </div>
        </Section>

        <Section title="Permissions" id="notifications">
          <div className="flex flex-wrap items-center gap-2 text-sm"><span>Microphone: <b>{mic}</b></span><Button size="sm" variant="outline" onClick={() => void checkMic()}>Check</Button><Button size="sm" variant="outline" onClick={() => void testMic()}>Request access</Button></div>
          <div className="flex flex-wrap items-center gap-2 text-sm"><span>Notifications: <b>{notif}</b></span>
            <Button size="sm" variant="outline" disabled={notif === "unsupported"} onClick={() => void Notification.requestPermission().then(setNotif)}>Allow notifications</Button></div>
          <p className="text-xs text-muted-foreground">Allowing notifications lets the browser show them. Scheduled daily reminders need a push service, which is not configured in this build.</p>
        </Section>

        <Section title="Account & data">
          {user ? (
            <>
              <p className="text-sm">Signed in as {user.email}</p>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => { setBusy(true); void syncAll().finally(() => setBusy(false)) }}>Sync now</Button>
                <span className="text-muted-foreground">{sync.data?.at ? `Last sync ${new Date(sync.data.at).toLocaleString()}` : "Not synced yet"}{sync.data?.error ? ` · ${sync.data.error}` : ""}</span>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">You are a guest. Data stays on this device.</p>}
          <Button size="sm" variant="outline" onClick={() => void exportData()}>Export my data (JSON)</Button>
          <p className="text-xs text-muted-foreground">Voice recordings are never stored. They are analysed in memory and discarded.</p>
        </Section>

        {user && (
          <Section title="Delete account">
            <p className="text-sm text-muted-foreground">This permanently deletes your account and all synced learning data. Type DELETE to confirm.</p>
            <div className="flex gap-2"><Input value={del} onChange={(e) => setDel(e.target.value)} aria-label="Type DELETE" /><Button variant="destructive" disabled={del !== "DELETE" || busy} onClick={() => void deleteAccount()}>Delete</Button></div>
          </Section>
        )}

        <Section title="About & sources">
          <p className="text-sm text-muted-foreground">Quran text, page layout and audio come from the configured content provider (see docs/CONTENT_SOURCES.md). The Quran text is never edited or generated by this app.</p>
        </Section>
        {msg && <Notice>{msg}</Notice>}
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      </div>
    </>
  )
}
