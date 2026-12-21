import { Play } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { ErrorState, Spinner, Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { useAudio } from "@/components/audio/AudioProvider"
import { useReciter } from "@/hooks/useReciter"

export default function Reciters() {
  const { reciters, selected, select, loading, error, reload } = useReciter()
  const audio = useAudio()
  return (
    <>
      <PageHeader title="Reciter library" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {loading && <Spinner />}
        {error && <ErrorState message={error} onRetry={reload} />}
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {reciters.map((r) => (
            <li key={r.label} className="flex items-center gap-3 px-4 py-3">
              <input type="radio" name="reciter" aria-label={`Select ${r.label}`} checked={selected?.label === r.label} disabled={r.id === null} onChange={() => void select(r.label)} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.label}</p>
                <p className="text-xs text-muted-foreground">{r.id === null ? "Not available from the current audio provider" : r.tagline}</p>
              </div>
              <Button size="sm" variant="outline" disabled={r.id === null}
                onClick={() => r.id !== null && void audio.play({ reciterId: r.id, reciterLabel: r.label, surah: 1, from: 1, to: 7 })}>
                <Play /> Preview
              </Button>
            </li>
          ))}
        </ul>
        <Notice>Audio is streamed from the configured provider and is only included where the provider permits this use. Offline copies are made from Downloads.</Notice>
      </div>
    </>
  )
}
