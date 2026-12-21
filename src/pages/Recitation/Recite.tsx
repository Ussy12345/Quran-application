import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Eye, EyeOff, Mic, Pause, Play, Square, Trash2 } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import PassagePicker from "@/components/memorization/PassagePicker"
import PassageText, { usePassageVerses } from "@/components/memorization/PassageText"
import Waveform from "@/components/recitation/Waveform"
import { usePassage } from "@/hooks/usePassage"
import { useRecorder } from "@/hooks/useRecorder"
import { useAsync } from "@/hooks/useAsync"
import { AiServiceError, aiConfigured, aiHealth, assessRecitation, canStartAssessment } from "@/services/ai/client"
import { saveRecitation } from "@/services/offline/repo"
import { usePrefs } from "@/app/prefs"
import { uid, nowIso } from "@/utils/id"
import { formatDuration } from "@/utils/quran"

export default function Recite() {
  const { t } = usePrefs()
  const { passage, error: passageError, set } = usePassage()
  const nav = useNavigate()
  const r = useRecorder()
  const verses = usePassageVerses(passage, !passageError)
  const health = useAsync(aiHealth, [])
  const [hide, setHide] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const url = useMemo(() => (r.blob ? URL.createObjectURL(r.blob) : null), [r.blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => { r.reset() }, [passage.surah, passage.from, passage.to]) // eslint-disable-line react-hooks/exhaustive-deps

  const recording = r.state === "recording" || r.state === "paused"
  const canRecord = !passageError && !!verses.data?.length

  async function analyse() {
    if (!r.blob || !verses.data) return
    setErr(null)
    setBusy(true)
    try {
      if (!(await canStartAssessment())) throw new AiServiceError("You have used today’s free AI assessments. Upgrade for more, or try again tomorrow.")
      const result = await assessRecitation(r.blob, passage, verses.data.map((v) => v.text_uthmani))
      const id = uid()
      await saveRecitation({ id, surah: passage.surah, from: passage.from, to: passage.to, at: nowIso(), result })
      r.reset() // the raw recording is discarded here and never stored
      nav(`/recite/results/${id}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Assessment failed.")
    } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title={t("recite")} subtitle={`Surah ${passage.surah} · Ayah ${passage.from}–${passage.to}`} back={false} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {!recording && r.state !== "stopped" && (
          <>
            <PassagePicker value={passage} onChange={set} />
            {passageError && <p role="alert" className="text-sm text-destructive">{passageError}</p>}
          </>
        )}

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setHide(!hide)}>{hide ? <Eye /> : <EyeOff />}{hide ? "Show text" : "Hide text"}</Button>
        </div>
        <PassageText verses={verses.data} hidden={hide} loading={verses.loading} error={verses.error} reload={verses.reload} />

        <Card className="space-y-4 p-5 text-center">
          {r.state === "idle" && (
            <>
              <p className="text-sm text-muted-foreground">Press the microphone, then recite the passage clearly.</p>
              <Button size="lg" disabled={!canRecord} onClick={() => void r.start()}><Mic /> Start recording</Button>
            </>
          )}
          {r.state === "requesting" && <p className="text-sm">Waiting for microphone permission…</p>}
          {recording && (
            <>
              <p className="flex items-center justify-center gap-2 text-lg font-semibold"><span className={`size-2.5 rounded-full bg-destructive ${r.state === "recording" ? "animate-pulse" : ""}`} /> {r.state === "recording" ? "Listening…" : "Paused"} <span className="tabular-nums">{formatDuration(r.seconds)}</span></p>
              <Waveform analyser={r.analyser} active={r.state === "recording"} />
              <div className="flex justify-center gap-3">
                {r.state === "recording" ? <Button variant="outline" onClick={r.pause}><Pause /> Pause</Button> : <Button variant="outline" onClick={r.resume}><Play /> Resume</Button>}
                <Button variant="destructive" onClick={r.stop}><Square /> Stop</Button>
              </div>
            </>
          )}
          {r.state === "stopped" && r.blob && (
            <>
              <p className="text-sm text-muted-foreground">Recorded {formatDuration(r.seconds)}. Nothing has been sent yet.</p>
              {url && <audio controls src={url} className="mx-auto w-full" />}
              <div className="flex flex-wrap justify-center gap-3">
                <Button size="lg" disabled={busy || r.seconds < 2} onClick={() => void analyse()}>{busy ? "Analysing…" : "Analyse recitation"}</Button>
                <Button variant="outline" disabled={busy} onClick={r.reset}><Trash2 /> Discard</Button>
              </div>
              {r.seconds < 2 && <p className="text-xs text-muted-foreground">The recording is too short to analyse.</p>}
            </>
          )}
          {(r.error || err) && <p role="alert" className="text-sm text-destructive">{r.error ?? err}</p>}
        </Card>

        {!aiConfigured && <Notice tone="warn">The AI service URL is not set, so assessment is unavailable. You can still record and listen back. See README → AI service.</Notice>}
        {aiConfigured && health.error && <Notice tone="warn">{health.error}</Notice>}
        {health.data && !health.data.asr_configured && <Notice tone="warn">The AI service is running but no speech-recognition provider is configured, so assessment will be refused until you add one.</Notice>}
        <Notice>{t("aiDisclaimer")}</Notice>
      </div>
    </>
  )
}
