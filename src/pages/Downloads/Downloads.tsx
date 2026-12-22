import { useState } from "react"
import PageHeader from "@/components/shared/PageHeader"
import { Notice, Spinner } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import DownloadAll from "./DownloadAll"
import { Select } from "@/components/ui/select"
import { useAsync } from "@/hooks/useAsync"
import { useReciter } from "@/hooks/useReciter"
import { getChapters } from "@/services/quran/api"
import { downloadPages, downloadSurahAudio, downloadSurahText, formatBytes, listDownloads, removeDownload, storageEstimate } from "@/services/offline/downloads"
import { TOTAL_PAGES } from "@/utils/quran"

export default function Downloads() {
  const list = useAsync(listDownloads, [])
  const est = useAsync(storageEstimate, [list.data])
  const chapters = useAsync(getChapters, [])
  const { selected } = useReciter()
  const [surah, setSurah] = useState(1)
  const [from, setFrom] = useState("1")
  const [to, setTo] = useState("20")
  const [prog, setProg] = useState<{ label: string; p: number } | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function run(label: string, job: (cb: (p: number) => void) => Promise<unknown>) {
    setErr(null)
    setProg({ label, p: 0 })
    try { await job((p) => setProg({ label, p })) } catch (e) { setErr(e instanceof Error ? e.message : "Download failed.") }
    setProg(null)
    list.reload()
  }
  const ch = chapters.data?.find((c) => c.id === surah)
  const total = (list.data ?? []).reduce((s, d) => s + d.bytes, 0)

  return (
    <>
      <PageHeader title="Offline downloads" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Card className="p-4 text-sm">
          <p><span className="font-medium">{formatBytes(total)}</span> downloaded</p>
          {est.data && <p className="text-muted-foreground">Device storage in use: {formatBytes(est.data.usage)} of about {formatBytes(est.data.quota)} available to this app</p>}
        </Card>

        <DownloadAll onDone={list.reload} />

        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Download a Surah</h2>
          <Select aria-label="Surah" value={surah} onChange={(e) => setSurah(Number(e.target.value))}>
            {(chapters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.id}. {c.name_simple}</option>)}
          </Select>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!!prog || !ch} onClick={() => ch && void run(`${ch.name_simple} text`, () => downloadSurahText(surah, ch.name_simple))}>Text</Button>
            <Button variant="outline" disabled={!!prog || !ch || !selected || selected.id === null}
              onClick={() => ch && selected?.id != null && void run(`${ch.name_simple} audio`, (cb) => downloadSurahAudio(selected.id!, selected.label, surah, ch.name_simple, cb))}>
              Audio ({selected?.label ?? "no reciter"})
            </Button>
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Download Mushaf pages</h2>
          <div className="grid grid-cols-2 gap-2"><Input aria-label="From page" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} /><Input aria-label="To page" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <Button disabled={!!prog} onClick={() => {
            const a = Number(from), b = Number(to)
            if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b > TOTAL_PAGES || a > b) return setErr(`Enter a valid range between 1 and ${TOTAL_PAGES}.`)
            if (b - a > 99) return setErr("Download at most 100 pages at a time.")
            void run(`Pages ${a}–${b}`, (cb) => downloadPages(a, b, cb))
          }}>Download pages</Button>
        </Card>

        {prog && <Card className="space-y-2 p-4"><p className="text-sm">Downloading {prog.label}…</p><Progress value={prog.p * 100} /></Card>}
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}

        <h2 className="pt-2 font-semibold">Downloaded content</h2>
        {list.loading && <Spinner />}
        {list.data?.length === 0 && <p className="text-sm text-muted-foreground">Nothing downloaded yet.</p>}
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {(list.data ?? []).map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1"><p className="font-medium">{d.label}</p><p className="text-xs text-muted-foreground">{formatBytes(d.bytes)} · {new Date(d.at).toLocaleDateString()}</p></div>
              <Button size="sm" variant="ghost" onClick={() => void removeDownload(d).then(list.reload)}>Remove</Button>
            </li>
          ))}
        </ul>
        <Notice>Downloads are stored only on this device, and only from providers whose terms allow offline use.</Notice>
      </div>
    </>
  )
}
