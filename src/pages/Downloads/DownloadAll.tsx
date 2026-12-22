import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { useReciter } from "@/hooks/useReciter"
import { downloadEverything, type AllProgress } from "@/services/offline/downloadAll"
import { formatBytes, storageEstimate } from "@/services/offline/downloads"
import { estimateAudioMB } from "@/services/audio/reciters"

const LABEL: Record<AllProgress["phase"], string> = { text: "Quran text", pages: "Mushaf pages", audio: "Reciter audio", done: "Finished" }

export default function DownloadAll({ onDone }: { onDone: () => void }) {
  const { selected } = useReciter()
  const [text, setText] = useState(true)
  const [pages, setPages] = useState(true)
  const [audio, setAudio] = useState(false)
  const [prog, setProg] = useState<AllProgress | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const stop = useRef(false)
  const reciterOk = selected?.id != null
  const audioMB = reciterOk ? estimateAudioMB(selected.id!) : 0

  async function start() {
    setMsg(null)
    if (!text && !pages && !audio) return setMsg("Choose something to download.")
    const est = await storageEstimate()
    const needed = (audio ? audioMB : 0) * 1_000_000 + 60_000_000
    if (est && est.quota - est.usage < needed) return setMsg(`There may not be enough free space on this device (about ${formatBytes(needed)} needed, ${formatBytes(Math.max(0, est.quota - est.usage))} available to the app).`)
    stop.current = false
    setBusy(true)
    try {
      await downloadEverything({
        text, pages,
        audio: audio && reciterOk ? { reciterId: selected.id!, reciterLabel: selected.label } : undefined,
        onProgress: setProg,
        shouldStop: () => stop.current,
      })
      setMsg("Everything you chose is now saved on this phone.")
    } catch (e) {
      setMsg((e as { name?: string })?.name === "AbortError" ? "Paused. Press Start to carry on where it stopped." : e instanceof Error ? e.message : "Download failed.")
    }
    setBusy(false)
    onDone()
  }

  const pct = prog ? Math.min(100, (prog.done / prog.total) * 100) : 0
  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Download everything (one time)</h2>
      <p className="text-sm text-muted-foreground">Save the Quran on this phone so it works without internet. Use Wi-Fi and keep this screen open. If it stops, press Start again and it continues.</p>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={text} disabled={busy} onChange={(e) => setText(e.target.checked)} /><span>Quran text, all 114 Surahs</span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={pages} disabled={busy} onChange={(e) => setPages(e.target.checked)} /><span>All 604 Mushaf pages</span></label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={audio} disabled={busy || !reciterOk} onChange={(e) => setAudio(e.target.checked)} />
        <span>The whole Quran in the voice of <b>{selected?.label ?? "your reciter"}</b>{reciterOk ? <span className="text-muted-foreground"> · about {audioMB} MB (an estimate)</span> : null}</span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={busy} onClick={() => void start()}>Start</Button>
        <Button variant="outline" disabled={!busy} onClick={() => { stop.current = true }}>Pause</Button>
      </div>
      {prog && (
        <div className="space-y-1">
          <p className="text-sm">{LABEL[prog.phase]}{prog.note ? ` · ${prog.note}` : ""}{prog.phase !== "done" ? ` · ${Math.floor(prog.done)} of ${prog.total}` : ""}</p>
          <Progress value={pct} />
          <p className="text-xs text-muted-foreground">{formatBytes(prog.bytes)} saved in this run</p>
        </div>
      )}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </Card>
  )
}
