import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Mic, Square } from "lucide-react"
import AyahMarker from "@/components/quran/AyahMarker"
import QuranText from "@/components/quran/QuranText"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Notice } from "@/components/shared/states"
import { speechSupported, useSpeech } from "@/hooks/useSpeech"
import { tokenize } from "@/utils/arabic"
import { alignPrefix } from "@/utils/liveAlign"
import { buildTestWords, evaluate, MAX_MISTAKES } from "@/utils/memTest"
import type { Verse } from "@/types/quran"

type Phase = "ready" | "listening" | "passed" | "failed" | "stopped"
const flag = (k: string, d: boolean) => { const v = localStorage.getItem(k); return v === null ? d : v === "1" }

/**
 * The memorization test: the Arabic is hidden, the person recites, words appear as they are recited correctly,
 * mistakes are shown in red. More than MAX_MISTAKES mistakes means the passage must be repeated.
 */
export default function MemorizationTest({ verses, onSave, onReadAgain, onExit }: {
  verses: Verse[]; onSave: (viaTest: boolean) => void; onReadAgain: () => void; onExit: () => void
}) {
  const words = useMemo(() => buildTestWords(verses), [verses])
  const norms = useMemo(() => words.map((w) => w.norm), [words])
  const strict = flag("qh-live-strict", false)
  const [phase, setPhase] = useState<Phase>("ready")
  const [heardText, setHeardText] = useState("")
  const [err, setErr] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [frozenMistakes, setFrozenMistakes] = useState<number[]>([])
  const [attempt, setAttempt] = useState(1)

  const speech = useSpeech({ onText: setHeardText, onError: (m) => { setErr(m); setPhase("ready") } })
  const heard = useMemo(() => tokenize(heardText), [heardText])
  const al = useMemo(() => alignPrefix(norms, heard), [norms, heard])
  const ev = useMemo(() => evaluate(al, words.length, strict ? "strict" : "gentle"), [al, words.length, strict])
  const done = phase === "passed" || phase === "failed" || phase === "stopped"
  const mistakes = done ? frozenMistakes : ev.mistakes
  const mistakeSet = useMemo(() => new Set(mistakes), [mistakes])

  useEffect(() => {
    if (phase !== "listening" || ev.outcome === "running") return
    speech.abort()
    setFrozenMistakes(ev.mistakes)
    setPhase(ev.outcome)
  }, [ev, phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function begin() {
    setErr(null)
    if (!speechSupported()) return setErr("This browser cannot listen. Use Chrome on Android.")
    if (!window.isSecureContext) return setErr("The microphone only works on a secure page. Open the app with https:// or through localhost.")
    if (!flag("qh-live-consent", false)) return setConsent(true)
    setConsent(false)
    setHeardText("")
    setFrozenMistakes([])
    setPhase("listening")
    speech.start(true)
  }
  function stop() {
    speech.abort()
    if (ev.finished) { setFrozenMistakes(ev.mistakes); setPhase(ev.outcome === "failed" ? "failed" : "passed"); return }
    setFrozenMistakes(ev.mistakes)
    setPhase("stopped")
  }
  function retry() { setAttempt((a) => a + 1); setHeardText(""); setFrozenMistakes([]); setErr(null); setPhase("ready") }

  const byAyah = useMemo(() => {
    const m = new Map<number, { w: (typeof words)[number]; i: number }[]>()
    words.forEach((w, i) => m.set(w.ayah, [...(m.get(w.ayah) ?? []), { w, i }]))
    return [...m.entries()]
  }, [words])

  const cls = (i: number): string => {
    if (mistakeSet.has(i)) return "rounded bg-[#FFD3C4] text-[#7A2415] underline decoration-wavy decoration-[#C2412D] dark:bg-[#7A3326] dark:text-[#FFE3DA]"
    if (done || al.states[i] === "ok") return al.states[i] === "ok" ? "rounded bg-[#DDEFE3] dark:bg-[#1F4A38]" : ""
    return "rounded bg-[#DDD6BF] text-transparent dark:bg-[#25564A]" // hidden until recited
  }

  const count = Math.min(mistakes.length, MAX_MISTAKES + 1)
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">Recite from memory{attempt > 1 ? ` · attempt ${attempt}` : ""}</p>
          <p className={`text-sm ${mistakes.length > MAX_MISTAKES ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
            Mistakes: {count} / {MAX_MISTAKES} allowed
          </p>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">The text is hidden. Each word appears when you recite it correctly. More than {MAX_MISTAKES} mistakes means you must repeat the passage.</p>
      </Card>

      <div className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-label="Passage to recite from memory">
        {byAyah.map(([ayah, list]) => (
          <p key={ayah} lang="ar" dir="rtl" className="quran-text leading-[2.6]" style={{ fontSize: "calc(1.6rem * var(--quran-scale, 1))" }}>
            {list.map(({ w, i }) => <span key={i} className={`mx-[0.12em] inline-block px-1 ${cls(i)}`}><QuranText text={w.text} /></span>)}
            <AyahMarker n={ayah} />
          </p>
        ))}
      </div>

      {err && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}

      {consent && (
        <Card className="space-y-3 p-4 text-sm">
          <p>The test listens through your browser’s speech recognition. On Chrome this is Google’s service, so <b>your voice is sent to that service</b>. This app does not record or store it.</p>
          <Button className="w-full" onClick={() => { localStorage.setItem("qh-live-consent", "1"); begin() }}>I understand, start</Button>
        </Card>
      )}

      {phase === "ready" && !consent && (
        <div className="grid gap-2">
          <Button size="lg" onClick={begin}><Mic /> Start reciting</Button>
          <Button variant="ghost" onClick={onExit}>Not yet, go back</Button>
          {!speechSupported() && (
            <Notice tone="warn">
              This browser cannot listen, so the test cannot run. If you are sure you have memorized it, you can still save it.
              <Button className="mt-2 w-full" variant="outline" onClick={() => onSave(false)}>Save as memorized without the test</Button>
            </Notice>
          )}
        </div>
      )}

      {phase === "listening" && (
        <Button size="lg" variant="destructive" className="w-full" onClick={stop}><Square /> Stop</Button>
      )}

      {phase === "passed" && (
        <Card className="space-y-3 border-primary p-4">
          <p className="font-medium">You passed with {mistakes.length} mistake{mistakes.length === 1 ? "" : "s"}.</p>
          <p className="text-sm text-muted-foreground">Save it as memorized and it will come back for revision tomorrow. This is a helper check, so please also recite to a teacher.</p>
          <div className="grid gap-2">
            <Button onClick={() => onSave(true)}>Save as memorized</Button>
            <Button variant="outline" onClick={retry}>Test again</Button>
          </div>
        </Card>
      )}

      {phase === "failed" && (
        <Card className="space-y-3 border-destructive p-4">
          <p className="font-medium">More than {MAX_MISTAKES} mistakes. Please repeat this passage.</p>
          <p className="text-sm text-muted-foreground">The words you missed are shown in red. Read the passage again, then take the test again.</p>
          <div className="grid gap-2">
            <Button onClick={onReadAgain}>Read it again</Button>
            <Button variant="outline" onClick={retry}>Try the test again</Button>
          </div>
        </Card>
      )}

      {phase === "stopped" && (
        <Card className="space-y-3 p-4">
          <p className="font-medium">The passage was not finished.</p>
          <p className="text-sm text-muted-foreground">To pass, recite the whole passage with no more than {MAX_MISTAKES} mistakes.</p>
          <div className="grid gap-2">
            <Button onClick={retry}>Try again</Button>
            <Button variant="outline" onClick={onReadAgain}>Read it again</Button>
          </div>
        </Card>
      )}

      {done && mistakes.length > 0 && (
        <p className="text-xs text-muted-foreground">Speech recognition can mishear. If a red word was recited correctly, try again, or use <Link className="underline" to="/recite">the full-page Recite screen</Link>.</p>
      )}
    </div>
  )
}
