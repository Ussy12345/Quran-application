import { useCallback, useEffect, useRef, useState } from "react"

export type RecState = "idle" | "requesting" | "recording" | "paused" | "stopped" | "error"

function pickMime(): string | undefined {
  const c = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
  return typeof MediaRecorder === "undefined" ? undefined : c.find((m) => MediaRecorder.isTypeSupported(m))
}

export function micErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access was blocked. Allow the microphone for this site in your browser settings, then try again."
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found on this device."
  if (name === "NotReadableError") return "The microphone is in use by another app."
  return "The microphone could not be started."
}

export function useRecorder() {
  const [state, setState] = useState<RecState>("idle")
  const [seconds, setSeconds] = useState(0)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const ctx = useRef<AudioContext | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const cleanup = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    void ctx.current?.close().catch(() => undefined)
    ctx.current = null
    setAnalyser(null)
  }, [])

  useEffect(() => cleanup, [cleanup])

  const tick = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000)
  }, [])

  const start = useCallback(async () => {
    setError(null)
    setBlob(null)
    setSeconds(0)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("error")
      setError("This browser cannot record audio. Try a recent Chrome, Edge, Safari or Firefox over HTTPS.")
      return
    }
    setState("requesting")
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      stream.current = s
      const ac = new AudioContext()
      ctx.current = ac
      const an = ac.createAnalyser()
      an.fftSize = 256
      ac.createMediaStreamSource(s).connect(an)
      setAnalyser(an)
      const mime = pickMime()
      const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined)
      chunks.current = []
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => {
        setBlob(new Blob(chunks.current, { type: r.mimeType || mime || "audio/webm" }))
        setState("stopped")
        cleanup()
      }
      rec.current = r
      r.start(500)
      setState("recording")
      tick()
    } catch (e) {
      cleanup()
      setState("error")
      setError(micErrorMessage(e))
    }
  }, [cleanup, tick])

  const pause = useCallback(() => {
    if (rec.current?.state === "recording") {
      rec.current.pause()
      if (timer.current) clearInterval(timer.current)
      setState("paused")
    }
  }, [])
  const resume = useCallback(() => {
    if (rec.current?.state === "paused") {
      rec.current.resume()
      tick()
      setState("recording")
    }
  }, [tick])
  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop()
  }, [])
  const reset = useCallback(() => {
    cleanup()
    setBlob(null)
    setSeconds(0)
    setError(null)
    setState("idle")
  }, [cleanup])

  return { state, seconds, blob, error, analyser, start, pause, resume, stop, reset }
}
