import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Eye } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import PassagePicker from "@/components/memorization/PassagePicker"
import PassageText, { usePassageVerses } from "@/components/memorization/PassageText"
import { usePassage } from "@/hooks/usePassage"
import { useLive } from "@/hooks/useLive"
import { listItems, recordRevision, startItem, addActivity } from "@/services/offline/repo"
import { formatDuration } from "@/utils/quran"

const RATINGS: [0 | 1 | 2 | 3, string][] = [[0, "Forgot"], [1, "Hard"], [2, "Good"], [3, "Easy"]]

export default function HifzExam() {
  const { passage, error, set } = usePassage()
  const nav = useNavigate()
  const [phase, setPhase] = useState<"ready" | "reciting" | "reveal">("ready")
  const [secs, setSecs] = useState(0)
  const verses = usePassageVerses(passage, !error && phase === "reveal")
  const items = useLive(listItems, [])
  const item = items.data?.find((i) => i.surah === passage.surah && i.from_ayah === passage.from && i.to_ayah === passage.to)

  useEffect(() => {
    if (phase !== "reciting") return
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [phase])

  async function rate(r: 0 | 1 | 2 | 3) {
    const target = item ?? await startItem(passage.surah, passage.from, passage.to)
    if (!target.confirmed_at) {
      await addActivity({ type: "hifz", surah: passage.surah })
      nav("/hifz/practice?" + new URLSearchParams({ surah: String(passage.surah), from: String(passage.from), to: String(passage.to) }))
      return
    }
    await recordRevision(target.id, r, "exam")
    nav("/hifz/revision")
  }

  return (
    <>
      <PageHeader title="Examination" subtitle="Recite without seeing the text" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {phase === "ready" && (
          <>
            <PassagePicker value={passage} onChange={set} />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button size="lg" className="w-full" disabled={!!error} onClick={() => { setSecs(0); setPhase("reciting") }}>Start examination</Button>
          </>
        )}
        {phase === "reciting" && (
          <Card className="space-y-4 p-6 text-center">
            <p className="text-sm text-muted-foreground">Recite Surah {passage.surah}, Ayah {passage.from}–{passage.to} from memory.</p>
            <p className="text-4xl font-semibold tabular-nums">{formatDuration(secs)}</p>
            <Button size="lg" onClick={() => setPhase("reveal")}><Eye /> I’m finished — show the text</Button>
          </Card>
        )}
        {phase === "reveal" && (
          <>
            <PassageText verses={verses.data} loading={verses.loading} error={verses.error} reload={verses.reload} />
            <Card className="space-y-3 p-4">
              <p className="font-medium">How did it go?</p>
              <div className="grid grid-cols-4 gap-2">
                {RATINGS.map(([r, label]) => <Button key={r} variant={r === 0 ? "outline" : "default"} onClick={() => void rate(r)}>{label}</Button>)}
              </div>
              <p className="text-xs text-muted-foreground">Your honest rating sets when this passage returns for revision. {item?.confirmed_at ? "" : "This passage is not confirmed as memorized yet, so rating it opens practice instead."}</p>
            </Card>
          </>
        )}
      </div>
    </>
  )
}
