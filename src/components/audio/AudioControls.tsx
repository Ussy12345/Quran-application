import { useState } from "react"
import { Link } from "react-router-dom"
import { Pause, Play, Repeat, SkipBack, SkipForward, Settings2 } from "lucide-react"
import { useAudio } from "./AudioProvider"
import { useReciter } from "@/hooks/useReciter"
import { Select } from "@/components/ui/select"
import { Button } from "@/components/ui/button"

export default function AudioControls({ surah, from, to }: { surah: number; from?: number; to?: number }) {
  const a = useAudio()
  const { selected, reciters, select, loading, error } = useReciter()
  const [open, setOpen] = useState(false)
  const [rr, setRr] = useState(1)
  const [ra, setRa] = useState(1)
  const mine = a.surah === surah && a.queue.length > 0

  function start() {
    if (!selected || selected.id === null) return
    void a.play({ reciterId: selected.id, reciterLabel: selected.label, surah, from, to, repeatAyah: ra, repeatRange: rr })
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-center gap-4">
        <button aria-label="Previous Ayah" disabled={!mine} onClick={a.prev} className="p-2 disabled:opacity-40"><SkipBack className="size-5" /></button>
        <button aria-label={mine && a.playing ? "Pause" : "Play"} disabled={loading || (!selected && !mine)}
          onClick={() => (mine ? a.toggle() : start())}
          className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
          {mine && a.playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </button>
        <button aria-label="Next Ayah" disabled={!mine} onClick={a.next} className="p-2 disabled:opacity-40"><SkipForward className="size-5" /></button>
        <button aria-label="Audio options" onClick={() => setOpen(!open)} className="p-2"><Settings2 className="size-5" /></button>
      </div>
      {error && <p className="mt-2 text-center text-xs text-destructive">Reciter list unavailable: {error}</p>}
      {a.error && mine && <p className="mt-2 text-center text-xs text-destructive">{a.error}</p>}
      {open && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <label className="col-span-2">Reciter
            <Select value={selected?.label ?? ""} onChange={(e) => void select(e.target.value)}>
              {reciters.map((r) => <option key={r.label} value={r.label} disabled={r.id === null}>{r.label}{r.id === null ? " (unavailable)" : ""}</option>)}
            </Select>
          </label>
          <label>Speed
            <Select value={a.speed} onChange={(e) => a.setSpeed(Number(e.target.value))}>
              {[0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
            </Select>
          </label>
          <label>Repeat each Ayah
            <Select value={ra} onChange={(e) => { setRa(Number(e.target.value)); a.setRepeatAyah(Number(e.target.value)) }}>
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}
            </Select>
          </label>
          <label>Repeat range
            <Select value={rr} onChange={(e) => { setRr(Number(e.target.value)); a.setRepeatRange(Number(e.target.value)) }}>
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}
            </Select>
          </label>
          <label className="flex items-center gap-2 self-end pb-3"><input type="checkbox" checked={a.autoNext} onChange={(e) => a.setAutoNext(e.target.checked)} /> Auto-play next</label>
          <div className="col-span-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={start} disabled={!selected}><Repeat /> Restart range</Button>
            <Button size="sm" variant="ghost" asChild><Link to="/quran/reciters">Reciter library</Link></Button>
          </div>
        </div>
      )}
    </div>
  )
}
