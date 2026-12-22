import { useCallback, useEffect, useRef, useState } from "react"

interface RecEvent { results: ArrayLike<ArrayLike<{ transcript: string }>> }
interface Recognizer {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: RecEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type Ctor = new () => Recognizer

function ctor(): Ctor | null {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && ctor() !== null
}

/** Android Chrome sometimes repeats the whole phrase in every result; desktop sends separate pieces. Handle both. */
export function mergeResults(texts: string[]): string {
  let out = ""
  for (const t of texts) {
    const s = t.trim()
    if (!s) continue
    if (!out || s.startsWith(out)) out = s
    else if (out.startsWith(s)) continue
    else out = out + " " + s
  }
  return out
}

export function speechErrorMessage(code: string): string {
  if (code === "not-allowed" || code === "service-not-allowed")
    return "Microphone or speech recognition was blocked. Allow the microphone for this site. The site must be opened with https:// or on localhost."
  if (code === "audio-capture") return "No microphone was found."
  if (code === "network") return "Speech recognition needs an internet connection."
  if (code === "language-not-supported") return "Arabic speech recognition is not available on this device."
  return "Speech recognition stopped unexpectedly."
}

/** Live speech recognition from the browser (on Chrome this is Google's speech service). Restarts itself when the browser ends a session. */
export function useSpeech(opts: { lang?: string; onText: (text: string) => void; onError: (message: string) => void }) {
  const cbs = useRef(opts)
  cbs.current = opts
  const rec = useRef<Recognizer | null>(null)
  const active = useRef(false)
  const committed = useRef("")
  const current = useRef("")
  const restarts = useRef<number[]>([])
  const [listening, setListening] = useState(false)

  const emit = () => cbs.current.onText((committed.current + " " + current.current).trim())

  const open = useCallback(() => {
    const C = ctor()
    if (!C) return
    const r = new C()
    r.lang = cbs.current.lang ?? "ar-SA"
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 1
    r.onresult = (e) => {
      const texts: string[] = []
      for (let i = 0; i < e.results.length; i++) texts.push(e.results[i][0]?.transcript ?? "")
      current.current = mergeResults(texts)
      emit()
    }
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return
      active.current = false
      setListening(false)
      cbs.current.onError(speechErrorMessage(e.error))
    }
    r.onend = () => {
      if (!active.current) { setListening(false); return }
      committed.current = (committed.current + " " + current.current).trim()
      current.current = ""
      const now = Date.now()
      restarts.current = restarts.current.filter((t) => now - t < 5000)
      restarts.current.push(now)
      if (restarts.current.length > 6) {
        active.current = false
        setListening(false)
        cbs.current.onError("Speech recognition keeps stopping. Check your connection and try again.")
        return
      }
      setTimeout(() => { if (active.current) open() }, 150)
    }
    rec.current = r
    try { r.start() } catch { /* already started */ }
  }, [])

  const start = useCallback((reset: boolean) => {
    if (!ctor()) { cbs.current.onError("This browser has no speech recognition. Use Chrome on Android."); return }
    if (reset) { committed.current = ""; current.current = "" }
    else { committed.current = (committed.current + " " + current.current).trim(); current.current = "" }
    active.current = true
    restarts.current = []
    setListening(true)
    open()
  }, [open])

  const abort = useCallback(() => {
    active.current = false
    setListening(false)
    try { rec.current?.abort() } catch { /* nothing to abort */ }
  }, [])

  useEffect(() => () => { active.current = false; try { rec.current?.abort() } catch { /* ignore */ } }, [])
  return { listening, start, abort }
}
