import { Link, useParams } from "react-router-dom"
import { Headphones, Mic } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { ErrorState, Notice, Spinner } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAudio } from "@/components/audio/AudioProvider"
import QuranText from "@/components/quran/QuranText"
import { useReciter } from "@/hooks/useReciter"
import { useLive } from "@/hooks/useLive"
import { getRecitation } from "@/services/offline/repo"
import { usePassageVerses } from "@/components/memorization/PassageText"
import { usePrefs } from "@/app/prefs"
import type { RecitationFinding } from "@/types/db"

const TIER_LABEL = {
  high: { name: "Likely issue", cls: "bg-destructive/15 text-destructive" },
  medium: { name: "Please repeat or review", cls: "bg-gold/30" },
  low: { name: "Audio unclear", cls: "bg-muted text-muted-foreground" },
} as const

export default function RecitationResults() {
  const { id } = useParams()
  const { t } = usePrefs()
  const rec = useLive(() => getRecitation(id ?? ""), [id])
  const audio = useAudio()
  const { selected } = useReciter()
  const passage = rec.data ? { surah: rec.data.surah, from: rec.data.from, to: rec.data.to } : { surah: 1, from: 1, to: 1 }
  const verses = usePassageVerses(passage, !!rec.data)

  if (rec.loading) return <Spinner />
  if (!rec.data) return <ErrorState message="This result is no longer available on this device." />
  const { result } = rec.data
  const byAyah = new Map<number, RecitationFinding[]>()
  result.findings.forEach((f) => byAyah.set(f.ayah, [...(byAyah.get(f.ayah) ?? []), f]))

  function hear(ayah: number) {
    if (selected?.id != null) void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah: passage.surah, from: ayah, to: ayah })
  }

  return (
    <>
      <PageHeader title="Recitation result" subtitle={`Surah ${passage.surah} · Ayah ${passage.from}–${passage.to}`} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Notice tone="warn">{t("aiDisclaimer")}</Notice>

        {!result.passage_identified ? (
          <Card className="space-y-2 p-5">
            <p className="font-medium">We could not reliably match your recitation to this passage.</p>
            <p className="text-sm text-muted-foreground">The audio may have been unclear, or a different passage was recited. Check the passage selection and record again in a quiet place.</p>
          </Card>
        ) : result.findings.length === 0 ? (
          <Card className="space-y-2 p-5">
            <p className="font-medium">No possible mistakes were detected.</p>
            <p className="text-sm text-muted-foreground">This does not prove your recitation is correct, especially for Tajweed, which this tool does not assess. Please recite to a qualified teacher.</p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {result.findings.map((f, i) => (
              <li key={i}>
                <Card className="space-y-2 p-4">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${TIER_LABEL[f.tier].cls}`}>{TIER_LABEL[f.tier].name}</span>
                  <p className="text-sm">{f.message}</p>
                  {f.expected && <p className="quran-text text-right" dir="rtl" lang="ar" style={{ fontSize: "1.6rem" }}><QuranText text={f.expected} /></p>}
                  <p className="text-xs text-muted-foreground">Ayah {passage.surah}:{f.ayah} · word {f.word_index + 1} · confidence {Math.round(f.confidence * 100)}%</p>
                  <Button size="sm" variant="outline" disabled={!selected} onClick={() => hear(f.ayah)}><Headphones /> Hear the correct recitation</Button>
                </Card>
              </li>
            ))}
          </ul>
        )}

        {verses.data && byAyah.size > 0 && (
          <Card className="space-y-2 p-4">
            <p className="text-sm font-medium">Where the possible issues are</p>
            {verses.data.map((v) => {
              const words = v.text_uthmani.split(/\s+/)
              const marks = new Set((byAyah.get(v.verse_number) ?? []).map((f) => f.word_index))
              return (
                <p key={v.id} dir="rtl" lang="ar" className="quran-text" style={{ fontSize: "1.6rem" }}>
                  {words.map((w, i) => <span key={i} className={marks.has(i) ? "rounded bg-gold/50 px-0.5" : ""}>{w} </span>)}
                </p>
              )
            })}
          </Card>
        )}

        {result.notes.length > 0 && <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        {!result.reference_verified && <Notice>The reference text came from the app, not from an independent copy held by the AI service.</Notice>}
        {result.transcript && <details className="text-sm"><summary className="cursor-pointer">What the speech recogniser heard (may be inaccurate)</summary><p dir="rtl" lang="ar" className="mt-2 font-arabic">{result.transcript}</p></details>}

        <div className="grid grid-cols-2 gap-3">
          <Button asChild><Link to={`/recite?surah=${passage.surah}&from=${passage.from}&to=${passage.to}`}><Mic /> Try again</Link></Button>
          <Button asChild variant="outline"><Link to="/progress">View progress</Link></Button>
        </div>
      </div>
    </>
  )
}
