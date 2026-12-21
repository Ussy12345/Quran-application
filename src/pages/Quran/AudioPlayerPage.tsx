import PageHeader from "@/components/shared/PageHeader"
import { EmptyState } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Pause, Play, SkipBack, SkipForward } from "lucide-react"
import { Link } from "react-router-dom"
import { useAudio } from "@/components/audio/AudioProvider"
import { Select } from "@/components/ui/select"
import { formatDuration } from "@/utils/quran"

export default function AudioPlayerPage() {
  const a = useAudio()
  if (!a.queue.length) {
    return (
      <>
        <PageHeader title="Player" />
        <EmptyState title="Nothing is playing" body="Open a Surah and press play." action={<Button asChild><Link to="/quran">Browse Surahs</Link></Button>} />
      </>
    )
  }
  return (
    <>
      <PageHeader title={a.reciterLabel ?? "Player"} subtitle={a.currentKey ? `Ayah ${a.currentKey}` : undefined} />
      <div className="mx-auto max-w-md space-y-6 p-6">
        <div>
          <input aria-label="Seek" type="range" min={0} max={Math.max(1, a.duration)} step={0.1} value={a.time} onChange={(e) => a.seek(Number(e.target.value))} className="w-full" />
          <div className="flex justify-between text-xs text-muted-foreground"><span>{formatDuration(a.time)}</span><span>{formatDuration(a.duration)}</span></div>
        </div>
        <div className="flex items-center justify-center gap-6">
          <button aria-label="Previous Ayah" onClick={a.prev} className="p-3"><SkipBack /></button>
          <button aria-label={a.playing ? "Pause" : "Play"} onClick={a.toggle} className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground">{a.playing ? <Pause /> : <Play />}</button>
          <button aria-label="Next Ayah" onClick={a.next} className="p-3"><SkipForward /></button>
        </div>
        {a.error && <p role="alert" className="text-center text-sm text-destructive">{a.error}</p>}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label>Speed<Select value={a.speed} onChange={(e) => a.setSpeed(Number(e.target.value))}>{[0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}</Select></label>
          <label>Repeat each Ayah<Select value={a.repeatAyah} onChange={(e) => a.setRepeatAyah(Number(e.target.value))}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}</Select></label>
          <label>Repeat range<Select value={a.repeatRange} onChange={(e) => a.setRepeatRange(Number(e.target.value))}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}</Select></label>
          <label className="flex items-center gap-2 self-end pb-3"><input type="checkbox" checked={a.autoNext} onChange={(e) => a.setAutoNext(e.target.checked)} /> Auto-play next</label>
        </div>
        <ul className="max-h-64 divide-y divide-border overflow-auto rounded-2xl border border-border bg-card text-sm">
          {a.queue.map((f, i) => <li key={f.verse_key} className={`px-4 py-2 ${i === a.index ? "bg-gold/20 font-medium" : ""}`}>Ayah {f.verse_key}</li>)}
        </ul>
      </div>
    </>
  )
}
