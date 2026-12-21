import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Eye, EyeOff, Headphones, Mic, Repeat } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import PassagePicker from "@/components/memorization/PassagePicker"
import PassageText, { usePassageVerses } from "@/components/memorization/PassageText"
import AudioControls from "@/components/audio/AudioControls"
import { useAudio } from "@/components/audio/AudioProvider"
import { usePassage } from "@/hooks/usePassage"
import { useLive } from "@/hooks/useLive"
import { confirmMemorized, listItems, markNeedsPractice, startItem, addActivity } from "@/services/offline/repo"

type Mode = "read" | "listen" | "memorize" | "reveal" | "repeat"
const MODES: [Mode, string][] = [["read", "Read"], ["listen", "Listen"], ["memorize", "Memorize"], ["reveal", "Reveal"], ["repeat", "Repeat"]]

export default function HifzPractice() {
  const { passage, error, set } = usePassage()
  const nav = useNavigate()
  const audio = useAudio()
  const [mode, setMode] = useState<Mode>("read")
  const [count, setCount] = useState(0)
  const [target, setTarget] = useState(10)
  const [single, setSingle] = useState<number | null>(null)
  const [confirm, setConfirm] = useState(false)
  const verses = usePassageVerses(passage, !error)
  const items = useLive(listItems, [])
  const existing = items.data?.find((i) => i.surah === passage.surah && i.from_ayah === passage.from && i.to_ayah === passage.to)

  useEffect(() => { setCount(0); setSingle(null); setConfirm(false) }, [passage.surah, passage.from, passage.to])

  const hidden = mode === "memorize"
  const shown = single !== null ? verses.data?.filter((v) => v.verse_number === single) : verses.data

  async function save() {
    const item = existing ?? await startItem(passage.surah, passage.from, passage.to)
    await confirmMemorized(item.id)
    nav("/hifz")
  }

  return (
    <>
      <PageHeader title="Memorization practice" subtitle={`Surah ${passage.surah} · Ayah ${passage.from}–${passage.to}`} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <PassagePicker value={passage} onChange={set} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <div role="tablist" className="grid grid-cols-5 rounded-xl bg-secondary p-1 text-xs sm:text-sm">
          {MODES.map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`rounded-lg py-2 ${mode === m ? "bg-card font-medium shadow-sm" : "text-muted-foreground"}`}>{label}</button>
          ))}
        </div>

        {mode === "memorize" && <Notice>The text is hidden. Recite from memory, then press Reveal to check yourself.</Notice>}
        {passage.to > passage.from && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Ayah-by-Ayah:</span>
            <Button size="sm" variant={single === null ? "default" : "outline"} onClick={() => setSingle(null)}>All</Button>
            {Array.from({ length: Math.min(passage.to - passage.from + 1, 30) }, (_, i) => passage.from + i).map((n) => (
              <Button key={n} size="sm" variant={single === n ? "default" : "outline"} onClick={() => setSingle(n)}>{n}</Button>
            ))}
          </div>
        )}

        <PassageText verses={shown} hidden={hidden} loading={verses.loading} error={verses.error} reload={verses.reload} current={audio.currentKey ? Number(audio.currentKey.split(":")[1]) : null} />

        {(mode === "listen" || mode === "repeat") && (
          <AudioControls surah={passage.surah} from={single ?? passage.from} to={single ?? passage.to} />
        )}

        {mode === "memorize" && <Button className="w-full" size="lg" onClick={() => { setMode("reveal"); void addActivity({ type: "hifz", surah: passage.surah }) }}><Eye /> Reveal text</Button>}
        {mode === "reveal" && <Button className="w-full" variant="outline" onClick={() => setMode("memorize")}><EyeOff /> Hide again</Button>}

        {mode === "repeat" && (
          <Card className="flex items-center gap-3 p-4">
            <Repeat className="size-5 text-primary" />
            <div className="flex-1">
              <p className="font-medium">{count} / {target} repetitions</p>
              <input aria-label="Repetition goal" type="range" min={3} max={50} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="w-full" />
            </div>
            <Button onClick={() => setCount((c) => c + 1)}>+1</Button>
            <Button variant="ghost" onClick={() => setCount(0)}>Reset</Button>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" asChild><Link to={`/recite?surah=${passage.surah}&from=${passage.from}&to=${passage.to}`}><Mic /> Check by reciting</Link></Button>
          <Button variant="outline" asChild><Link to={`/hifz/exam?surah=${passage.surah}&from=${passage.from}&to=${passage.to}`}><Headphones /> Examination</Link></Button>
        </div>

        <Card className="space-y-3 p-4">
          <p className="text-sm text-muted-foreground">Opening or reading a passage does not mark it as memorized. Only you can confirm that.</p>
          {!confirm ? (
            <div className="flex gap-2">
              <Button disabled={!!error || !verses.data?.length} onClick={() => setConfirm(true)}>I have memorized this</Button>
              <Button variant="outline" disabled={!!error} onClick={() => void startItem(passage.surah, passage.from, passage.to).then(() => nav("/hifz"))}>Add to my Hifz list</Button>
              {existing?.confirmed_at && <Button variant="ghost" onClick={() => void markNeedsPractice(existing.id)}>Needs more practice</Button>}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-medium">Confirm that you can recite Surah {passage.surah}, Ayah {passage.from}–{passage.to} from memory?</p>
              <div className="flex gap-2"><Button onClick={() => void save()}>Yes, confirm</Button><Button variant="ghost" onClick={() => setConfirm(false)}>Not yet</Button></div>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
