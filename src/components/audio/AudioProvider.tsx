import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { getVerseAudio } from "@/services/quran/api"
import { AUDIO_CACHE } from "@/services/offline/downloads"
import type { VerseAudio } from "@/types/quran"

export interface PlayOptions {
  reciterId: number
  reciterLabel: string
  surah: number
  from?: number
  to?: number
  repeatAyah?: number // total plays per ayah (1 = no repeat)
  repeatRange?: number // total plays of the whole range
}

interface AudioState {
  queue: VerseAudio[]
  index: number
  playing: boolean
  loading: boolean
  error: string | null
  time: number
  duration: number
  speed: number
  autoNext: boolean
  reciterLabel: string | null
  surah: number | null
  repeatAyah: number
  repeatRange: number
}

interface AudioApi extends AudioState {
  currentKey: string | null
  play: (o: PlayOptions) => Promise<void>
  toggle: () => void
  next: () => void
  prev: () => void
  stop: () => void
  seek: (t: number) => void
  setSpeed: (s: number) => void
  setAutoNext: (v: boolean) => void
  setRepeatAyah: (n: number) => void
  setRepeatRange: (n: number) => void
}

const initial: AudioState = {
  queue: [], index: 0, playing: false, loading: false, error: null, time: 0, duration: 0,
  speed: 1, autoNext: true, reciterLabel: null, surah: null, repeatAyah: 1, repeatRange: 1,
}

const Ctx = createContext<AudioApi | null>(null)

async function resolveSrc(url: string, revoke: (u: string) => void): Promise<string> {
  try {
    if (typeof caches !== "undefined") {
      const hit = await (await caches.open(AUDIO_CACHE)).match(url)
      if (hit) {
        const obj = URL.createObjectURL(await hit.blob())
        revoke(obj)
        return obj
      }
    }
  } catch {
    /* fall through to network URL */
  }
  return url
}

export function AudioProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<AudioState>(initial)
  const sRef = useRef(s)
  sRef.current = s
  const audio = useRef<HTMLAudioElement | null>(null)
  const objectUrl = useRef<string | null>(null)
  const ayahPlays = useRef(0)
  const rangePlays = useRef(0)
  const lastOpts = useRef<PlayOptions | null>(null)
  const playRef = useRef<((o: PlayOptions) => Promise<void>) | null>(null)

  if (!audio.current && typeof Audio !== "undefined") audio.current = new Audio()

  const patch = useCallback((p: Partial<AudioState>) => setS((x) => ({ ...x, ...p })), [])

  const load = useCallback(async (index: number, autoplay = true) => {
    const a = audio.current
    const q = sRef.current.queue
    if (!a || !q[index]) return
    patch({ index, loading: true, error: null })
    const src = await resolveSrc(q[index].url, (u) => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = u
    })
    a.src = src
    a.playbackRate = sRef.current.speed
    try {
      if (autoplay) await a.play()
      patch({ loading: false, playing: autoplay })
    } catch {
      patch({ loading: false, playing: false, error: "Audio could not be played. Check your connection or download it first." })
    }
  }, [patch])

  useEffect(() => {
    const a = audio.current
    if (!a) return
    const onTime = () => patch({ time: a.currentTime, duration: Number.isFinite(a.duration) ? a.duration : 0 })
    const onEnd = () => {
      const st = sRef.current
      ayahPlays.current += 1
      if (ayahPlays.current < st.repeatAyah) {
        a.currentTime = 0
        void a.play()
        return
      }
      ayahPlays.current = 0
      if (st.index < st.queue.length - 1 && st.autoNext) {
        void load(st.index + 1)
        return
      }
      rangePlays.current += 1
      if (st.autoNext && rangePlays.current < st.repeatRange) {
        void load(0)
        return
      }
      rangePlays.current = 0
      const o = lastOpts.current
      if (st.autoNext && o && o.to === undefined && st.surah !== null && st.surah < 114) {
        void playRef.current?.({ ...o, surah: st.surah + 1, from: 1 })
        return
      }
      patch({ playing: false })
    }
    const onErr = () => patch({ loading: false, playing: false, error: "Audio failed to load." })
    a.addEventListener("timeupdate", onTime)
    a.addEventListener("loadedmetadata", onTime)
    a.addEventListener("ended", onEnd)
    a.addEventListener("error", onErr)
    return () => {
      a.removeEventListener("timeupdate", onTime)
      a.removeEventListener("loadedmetadata", onTime)
      a.removeEventListener("ended", onEnd)
      a.removeEventListener("error", onErr)
    }
  }, [load, patch])

  const play = useCallback(async (o: PlayOptions) => {
    lastOpts.current = o
    patch({ loading: true, error: null, reciterLabel: o.reciterLabel, surah: o.surah })
    try {
      const all = await getVerseAudio(o.reciterId, o.surah)
      const from = o.from ?? 1
      const to = o.to ?? Number.MAX_SAFE_INTEGER
      const queue = all.filter((f) => {
        const n = Number(f.verse_key.split(":")[1])
        return n >= from && n <= to
      })
      if (!queue.length) throw new Error("No audio available for this passage from the selected reciter.")
      ayahPlays.current = 0
      rangePlays.current = 0
      sRef.current = { ...sRef.current, queue, repeatAyah: o.repeatAyah ?? sRef.current.repeatAyah, repeatRange: o.repeatRange ?? sRef.current.repeatRange }
      patch({ queue, repeatAyah: sRef.current.repeatAyah, repeatRange: sRef.current.repeatRange })
      await load(0)
    } catch (e) {
      patch({ loading: false, playing: false, error: e instanceof Error ? e.message : "Audio unavailable." })
    }
  }, [load, patch])

  playRef.current = play

  const api = useMemo<AudioApi>(() => ({
    ...s,
    currentKey: s.queue[s.index]?.verse_key ?? null,
    play,
    toggle: () => {
      const a = audio.current
      if (!a || !sRef.current.queue.length) return
      if (a.paused) void a.play().then(() => patch({ playing: true })).catch(() => patch({ playing: false }))
      else {
        a.pause()
        patch({ playing: false })
      }
    },
    next: () => { ayahPlays.current = 0; if (sRef.current.index < sRef.current.queue.length - 1) void load(sRef.current.index + 1) },
    prev: () => { ayahPlays.current = 0; if (sRef.current.index > 0) void load(sRef.current.index - 1) },
    stop: () => {
      audio.current?.pause()
      patch({ playing: false, queue: [], index: 0, time: 0, duration: 0 })
    },
    seek: (t) => { if (audio.current) audio.current.currentTime = t },
    setSpeed: (sp) => { if (audio.current) audio.current.playbackRate = sp; patch({ speed: sp }) },
    setAutoNext: (v) => patch({ autoNext: v }),
    setRepeatAyah: (n) => patch({ repeatAyah: Math.max(1, n) }),
    setRepeatRange: (n) => patch({ repeatRange: Math.max(1, n) }),
  }), [s, play, load, patch])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAudio(): AudioApi {
  const c = useContext(Ctx)
  if (!c) throw new Error("useAudio must be used inside AudioProvider")
  return c
}
