import { Link } from "react-router-dom"
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react"
import { useAudio } from "@/components/audio/AudioProvider"

export default function MiniPlayer() {
  const a = useAudio()
  if (!a.queue.length) return null
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.9rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-brand px-3 py-2 text-ivory shadow-lg md:bottom-4 md:left-72 md:right-4 md:max-w-md">
      <Link to="/quran/player" className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{a.reciterLabel}</p>
        <p className="truncate text-xs text-ivory/70">{a.currentKey ? `Ayah ${a.currentKey}` : ""}{a.error ? ` · ${a.error}` : ""}</p>
      </Link>
      <button aria-label="Previous Ayah" onClick={a.prev} className="p-2"><SkipBack className="size-4" /></button>
      <button aria-label={a.playing ? "Pause" : "Play"} onClick={a.toggle} className="grid size-9 place-items-center rounded-full bg-gold text-brand">
        {a.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <button aria-label="Next Ayah" onClick={a.next} className="p-2"><SkipForward className="size-4" /></button>
      <button aria-label="Close player" onClick={a.stop} className="p-2"><X className="size-4" /></button>
    </div>
  )
}
