import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, ChevronLeft, ChevronRight, Headphones, Mic, Settings2, Square, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import MushafPage from "@/components/quran/MushafPage"
import QuranText from "@/components/quran/QuranText"
import { useAudio } from "@/components/audio/AudioProvider"
import { usePrefs } from "@/app/prefs"
import { useAsync } from "@/hooks/useAsync"
import { useReciter } from "@/hooks/useReciter"
import { speechSupported, useSpeech } from "@/hooks/useSpeech"
import { getBismillahText, getChapters, getVerseByKey, getVersesByPage } from "@/services/quran/api"
import { getPosition, saveRecitation } from "@/services/offline/repo"
import { alignPrefix, confirmedMistakes, type WordState } from "@/utils/liveAlign"
import { normalizeWord, tokenize } from "@/utils/arabic"
import { buildLines, buildRows, type Row } from "@/utils/mushaf"
import { parseVerseKey, TOTAL_PAGES } from "@/utils/quran"
import { nowIso, uid } from "@/utils/id"
import type { Verse } from "@/types/quran"
import type { RecitationFinding } from "@/types/db"

interface RefWord { ri: number; wi: number; key: string; verse: number; norm: string; text: string }
interface Mistake { page: number; idx: number; key: string; expected: string; heard: string | null; kind: "missing" | "substituted" }
type Phase = "idle" | "listening" | "correcting"

const flag = (k: string, d: boolean) => { const v = localStorage.getItem(k); return v === null ? d : v === "1" }
const setFlag = (k: string, v: boolean) => localStorage.setItem(k, v ? "1" : "0")

export default function ReciteLive() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const audio = useAudio()
  const { prefs } = usePrefs()
  const dark = prefs.theme === "dark"
  const { selected } = useReciter()
  const chapters = useAsync(getChapters, [])
  const bism = useAsync(getBismillahText, [])
  const byId = useMemo(() => new Map((chapters.data ?? []).map((c) => [c.id, c])), [chapters.data])

  const pSurah = Number(sp.get("surah")) || 0
  const pFrom = Number(sp.get("from")) || 0
  const pTo = Number(sp.get("to")) || 0
  const startKey = pSurah && pFrom ? `${pSurah}:${pFrom}` : null
  const endKey = pSurah && pTo ? `${pSurah}:${pTo}` : null

  const [page, setPage] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<{ page: number; verses: Verse[] } | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [heardText, setHeardText] = useState("")
  const [baseline, setBaseline] = useState(0)
  const [startIdx, setStartIdx] = useState(0)
  const [frozen, setFrozen] = useState<WordState[]>([])
  const [mistakes, setMistakes] = useState<Mistake[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [sheet, setSheet] = useState<"none" | "settings" | "consent" | "summary">("none")
  const [detect, setDetect] = useState(() => flag("qh-live-detect", true))
  const [autoPlay, setAutoPlay] = useState(() => flag("qh-live-autoplay", true))
  const [strict, setStrict] = useState(() => flag("qh-live-strict", false))
  const [needContinue, setNeedContinue] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const handled = useRef(new Set<number>())
  const correction = useRef<{ firstIdx: number } | null>(null)
  const sawPlay = useRef(false)
  const initDone = useRef(false)

  // --- which page to open first
  useEffect(() => {
    let alive = true
    ;(async () => {
      if (startKey) return (await getVerseByKey(startKey)).page_number
      return (await getPosition())?.page ?? 1
    })().then((p) => alive && setPage(p)).catch(() => alive && setPage(1))
    return () => { alive = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (page === null) return
    let alive = true
    setLoadErr(null)
    getVersesByPage(page).then((v) => alive && setLoaded({ page, verses: v })).catch((e: unknown) => alive && setLoadErr(e instanceof Error ? e.message : "Could not load this page."))
    return () => { alive = false }
  }, [page])

  // --- the page as rows, and the list of words the reciter is expected to say
  const layout = useMemo(() => {
    if (!loaded) return null
    const lines = buildLines(loaded.verses)
    if (!lines) return { rows: null as Row[] | null, ref: [] as RefWord[], idxAt: new Map<string, number>(), firstOf: new Map<string, number>(), lastOf: new Map<string, number>() }
    const rows = buildRows(lines, loaded.page, (s) => byId.get(s)?.bismillah_pre ?? false)
    const ref: RefWord[] = []
    const idxAt = new Map<string, number>(), firstOf = new Map<string, number>(), lastOf = new Map<string, number>()
    rows.forEach((r, ri) => {
      if (r.kind !== "line") return
      r.line.words.forEach((w, wi) => {
        if (w.end) return
        const norm = normalizeWord(w.text)
        if (!norm) return
        const i = ref.length
        ref.push({ ri, wi, key: w.key, verse: w.verse, norm, text: w.text.split("\u00a0")[0] })
        idxAt.set(`${ri}:${wi}`, i)
        if (!firstOf.has(w.key)) firstOf.set(w.key, i)
        lastOf.set(w.key, i)
      })
    })
    return { rows, ref, idxAt, firstOf, lastOf }
  }, [loaded, byId])
  const refWords = layout?.ref ?? []
  const refNorms = useMemo(() => refWords.map((r) => r.norm), [refWords])

  useEffect(() => {
    if (initDone.current || !layout || refWords.length === 0) return
    initDone.current = true
    setStartIdx(startKey ? layout.firstOf.get(startKey) ?? 0 : 0)
  }, [layout, refWords.length, startKey])

  // --- listening
  const speech = useSpeech({ onText: setHeardText, onError: (m) => { setErr(m); setPhase("idle") } })
  const heardWords = useMemo(() => tokenize(heardText), [heardText])
  const al = useMemo(() => alignPrefix(refNorms.slice(startIdx), heardWords.slice(baseline)), [refNorms, startIdx, heardWords, baseline])
  const states: WordState[] = useMemo(
    () => refWords.map((_, i) => (i < startIdx ? frozen[i] ?? "pending" : al.states[i - startIdx] ?? "pending")),
    [refWords, startIdx, frozen, al]
  )
  const progress = startIdx + al.progress
  const live = useRef({ states, heardLen: heardWords.length })
  live.current = { states, heardLen: heardWords.length }

  const correct = useCallback((key: string) => {
    if (selected?.id == null || !layout) return
    speech.abort()
    correction.current = { firstIdx: layout.firstOf.get(key) ?? 0 }
    sawPlay.current = false
    setNeedContinue(false)
    setPhase("correcting")
    const k = parseVerseKey(key)
    if (k) void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah: k.surah, from: k.ayah, to: k.ayah })
  }, [selected, layout, speech, audio])

  // a mistake is only judged once a few more words have been recited after it
  useEffect(() => {
    if (phase !== "listening" || !detect || !loaded) return
    const rel = confirmedMistakes(al, strict ? "strict" : "gentle")
    const fresh = rel.map((r) => r + startIdx).filter((i) => !handled.current.has(i))
    if (!fresh.length) return
    const added: Mistake[] = fresh.map((i) => {
      handled.current.add(i)
      return { page: loaded.page, idx: i, key: refWords[i].key, expected: refWords[i].text, heard: al.heardFor[i - startIdx], kind: al.states[i - startIdx] === "skipped" ? "missing" : "substituted" }
    })
    setMistakes((m) => [...m, ...added])
    if (autoPlay) correct(refWords[fresh[0]].key)
  }, [al]) // eslint-disable-line react-hooks/exhaustive-deps

  const resume = useCallback(() => {
    const c = correction.current
    if (!c) return
    correction.current = null
    setFrozen(live.current.states.slice(0, c.firstIdx))
    setStartIdx(c.firstIdx)
    setBaseline(live.current.heardLen)
    handled.current.forEach((i) => { if (i >= c.firstIdx) handled.current.delete(i) })
    setNeedContinue(false)
    setPhase("listening")
    speech.start(false)
  }, [speech])

  // after the reciter has read the Ayah, ask the user to read it again
  useEffect(() => {
    if (phase !== "correcting") return
    if (audio.playing) { sawPlay.current = true; return }
    if (sawPlay.current) resume()
  }, [phase, audio.playing]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== "correcting") return
    const t = setTimeout(() => { if (!sawPlay.current) setNeedContinue(true) }, 4000)
    return () => clearTimeout(t)
  }, [phase])

  // turn the page by itself when the end of the page is reached
  useEffect(() => {
    if (phase !== "listening" || !loaded || refWords.length === 0) return
    if (progress >= refWords.length && loaded.page < TOTAL_PAGES) {
      setBaseline(heardWords.length)
      setStartIdx(0)
      setFrozen([])
      handled.current.clear()
      setPage(loaded.page + 1)
    }
  }, [progress, phase, loaded, refWords.length]) // eslint-disable-line react-hooks/exhaustive-deps

  function finish() {
    speech.abort()
    audio.stop()
    correction.current = null
    const rel = detect ? confirmedMistakes(al, strict ? "strict" : "gentle", true) : []
    const extra: Mistake[] = loaded ? rel.map((r) => r + startIdx).filter((i) => !handled.current.has(i)).map((i) => ({
      page: loaded.page, idx: i, key: refWords[i].key, expected: refWords[i].text,
      heard: al.heardFor[i - startIdx], kind: (al.states[i - startIdx] === "skipped" ? "missing" : "substituted") as Mistake["kind"],
    })) : []
    const all = [...mistakes, ...extra]
    setMistakes(all)
    setPhase("idle")
    if (progress > startIdx || heardWords.length > baseline) {
      const from = refWords[startIdx] ? parseVerseKey(refWords[startIdx].key) : null
      const to = refWords[Math.max(0, progress - 1)] ? parseVerseKey(refWords[Math.max(0, progress - 1)].key) : null
      if (from && to) {
        const findings: RecitationFinding[] = all.map((m) => ({
          ayah: parseVerseKey(m.key)?.ayah ?? 0, word_index: 0, kind: m.kind, expected: m.expected, heard: m.heard,
          confidence: 0.5, tier: "medium", message: m.kind === "missing" ? "This word may have been skipped." : "A different word may have been recited here.",
        }))
        const id = uid()
        setSavedId(id)
        void saveRecitation({
          id, surah: from.surah, from: from.ayah, to: Math.max(from.ayah, to.ayah), at: nowIso(),
          result: {
            session_id: id, passage_identified: true, overall_confidence: 0.5, overall_tier: "medium", findings, transcript: heardText, reference_verified: false,
            notes: ["Live recognition by your browser's speech service. Treat the marks as hints only.", "Tajweed is not assessed."],
          },
        })
      }
      setSheet("summary")
    }
  }

  // stop automatically after the last Ayah when a passage was chosen
  useEffect(() => {
    if (phase !== "listening" || !endKey || !layout) return
    const last = layout.lastOf.get(endKey)
    if (last !== undefined && progress > last) finish()
  }, [progress, phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function begin() {
    setErr(null)
    if (!speechSupported()) return setErr("This browser has no speech recognition. Please use Chrome on Android.")
    if (!window.isSecureContext) return setErr("The microphone only works on a secure page. Open the app with https:// or through localhost.")
    if (!flag("qh-live-consent", false)) return setSheet("consent")
    if (!layout?.rows) return setErr("This page has no line layout, so it cannot be followed.")
    setSheet("none")
    setMistakes([])
    setSavedId(null)
    handled.current.clear()
    setHeardText("")
    setBaseline(0)
    setFrozen([])
    setPhase("listening")
    speech.start(true)
  }

  function chooseStart(ri: number, wi: number) {
    if (phase !== "idle" || !layout) return
    const idx = layout.idxAt.get(`${ri}:${wi}`)
    if (idx === undefined) return
    setStartIdx(idx)
    setFrozen([])
    setBaseline(heardWords.length)
    handled.current.clear()
  }

  const goPage = (n: number) => { if (phase === "idle" && n >= 1 && n <= TOTAL_PAGES) { initDone.current = true; setStartIdx(0); setFrozen([]); setHeardText(""); setBaseline(0); setMistakes([]); setPage(n) } }

  const currentKey = refWords[Math.min(progress, Math.max(0, refWords.length - 1))]?.key ?? null
  const markIdx = useMemo(() => new Set(mistakes.filter((m) => loaded && m.page === loaded.page).map((m) => m.idx)), [mistakes, loaded])

  const wordClass = (ri: number, wi: number, w: { key: string; end: boolean }): string => {
    const idx = layout?.idxAt.get(`${ri}:${wi}`)
    if (idx !== undefined && markIdx.has(idx) && states[idx] !== "ok")
      return dark ? "bg-[#7A3326] underline decoration-wavy" : "bg-[#FFD3C4] underline decoration-[#C2412D] decoration-wavy"
    if (phase !== "idle" && w.key === currentKey) return dark ? "bg-[#8A7418]/70" : "bg-[#FFE066]/85"
    if (idx !== undefined && states[idx] === "ok") return dark ? "bg-[#1F4A38]" : "bg-[#DDEFE3]"
    if (phase === "idle" && idx === startIdx && progress === startIdx) return dark ? "bg-[#3C4F46]" : "bg-[#EFE6C8]"
    return ""
  }

  const paper = dark ? "#14231D" : "#FFF8E6"
  const vars = {
    "--page-paper": paper, "--ayah-ring": dark ? "#7FC8A0" : "#2F7D5B", "--ayah-fill": dark ? "#1D3A2E" : "#E4F1E8", "--ayah-num": dark ? "#CDE9D8" : "#1B4D38",
    "--banner-bg": dark ? "#1F3A30" : "#E4F1E8", "--banner-line": dark ? "#3E7A5C" : "#8FC4A8", background: paper, color: dark ? "#F2EBD3" : "#111111",
  } as CSSProperties
  const surahName = refWords[0] ? byId.get(parseVerseKey(refWords[0].key)?.surah ?? 0)?.name_simple : ""
  const shownMistakes = mistakes.filter((m, i, a) => a.findIndex((x) => x.page === m.page && x.idx === m.idx) === i)
  const status =
    phase === "listening" ? `Listening… Ayah ${currentKey ?? ""}`
      : phase === "correcting" ? `Check Ayah ${correction.current ? currentKey : ""}: the reciter is reading it. Then read it again.`
        : "Tap the microphone and recite. Tap a word first to start from there."

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={vars}>
      <div className="flex shrink-0 items-center gap-1 bg-[#123D32] px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-[#F7F4EA]">
        <button aria-label="Back" onClick={() => { speech.abort(); audio.stop(); nav("/") }} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ArrowLeft className="size-5" /></button>
        <p className="min-w-0 flex-1 truncate text-center text-sm font-medium">Recite · {surahName} · Page {loaded?.page ?? page ?? ""}</p>
        <button aria-label="Settings" onClick={() => setSheet("settings")} className="grid size-10 place-items-center rounded-full active:bg-white/10"><Settings2 className="size-5" /></button>
      </div>

      {loadErr && <div role="alert" className="m-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{loadErr}</div>}
      {!layout && !loadErr && <div className="m-6 text-center text-sm text-muted-foreground" role="status">Loading the page…</div>}
      {layout && !layout.rows && <div className="m-6 text-center text-sm">The line layout for this page is not available, so live recitation cannot follow it. Try another page.</div>}
      {layout?.rows && loaded && (
        <MushafPage rows={layout.rows} page={loaded.page} byId={byId} bism={bism.data} wordClass={(ri, wi, w) => wordClass(ri, wi, w)} onWord={(ri, wi) => chooseStart(ri, wi)} />
      )}

      <div className="shrink-0 bg-[#123D32] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 text-[#F7F4EA]">
        {err && <p role="alert" className="mb-2 rounded-lg bg-white/15 px-3 py-2 text-xs">{err}</p>}
        <p className="mb-2 text-center text-xs text-[#F7F4EA]/80" aria-live="polite">{status}</p>
        <div className="flex items-center justify-between">
          <button aria-label="Next page" disabled={phase !== "idle" || (loaded?.page ?? 1) >= TOTAL_PAGES} onClick={() => goPage((loaded?.page ?? 1) + 1)} className="grid size-11 place-items-center rounded-full bg-white/10 active:bg-white/20 disabled:opacity-40"><ChevronLeft className="size-6" /></button>
          {phase === "idle" ? (
            <button aria-label="Start reciting" onClick={begin} disabled={!layout?.rows} className="grid size-14 place-items-center rounded-full bg-[#D4AF67] text-[#123D32] shadow active:brightness-95 disabled:opacity-50"><Mic className="size-6" /></button>
          ) : (
            <button aria-label="Stop reciting" onClick={finish} className="grid size-14 animate-pulse place-items-center rounded-full bg-[#C2412D] text-white shadow"><Square className="size-5" /></button>
          )}
          <button aria-label="Previous page" disabled={phase !== "idle" || (loaded?.page ?? 1) <= 1} onClick={() => goPage((loaded?.page ?? 1) - 1)} className="grid size-11 place-items-center rounded-full bg-white/10 active:bg-white/20 disabled:opacity-40"><ChevronRight className="size-6" /></button>
        </div>
        {phase === "correcting" && needContinue && <Button className="mt-2 w-full" variant="gold" onClick={resume}>Continue reciting</Button>}
      </div>

      {sheet !== "none" && (
        <div className="absolute inset-x-0 bottom-0 z-10 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-card-foreground shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-medium">{sheet === "settings" ? "Recitation settings" : sheet === "consent" ? "Before you start" : "Your recitation"}</p>
            <button aria-label="Close" onClick={() => setSheet("none")} className="grid size-9 place-items-center rounded-full bg-secondary"><X className="size-4" /></button>
          </div>

          {sheet === "consent" && (
            <div className="space-y-3 text-sm">
              <p>Live recitation uses your browser’s speech recognition. On Chrome this is Google’s service, so <b>your voice is sent to that service</b> to be turned into text. This app does not record or store your voice.</p>
              <p className="text-muted-foreground">It is a helper for practice. It can be wrong, and it does not judge Tajweed. Please recite to a qualified teacher.</p>
              <Button className="w-full" onClick={() => { setFlag("qh-live-consent", true); setSheet("none"); begin() }}>I understand, start</Button>
            </div>
          )}

          {sheet === "settings" && (
            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between gap-3"><span>Mark mistakes</span><input type="checkbox" checked={detect} onChange={(e) => { setDetect(e.target.checked); setFlag("qh-live-detect", e.target.checked) }} /></label>
              <label className="flex items-center justify-between gap-3"><span>Let the reciter read the Ayah when I make a mistake</span><input type="checkbox" checked={autoPlay} onChange={(e) => { setAutoPlay(e.target.checked); setFlag("qh-live-autoplay", e.target.checked) }} /></label>
              <div>
                <p className="mb-1">Sensitivity</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={strict ? "outline" : "default"} onClick={() => { setStrict(false); setFlag("qh-live-strict", false) }}>Gentle</Button>
                  <Button variant={strict ? "default" : "outline"} onClick={() => { setStrict(true); setFlag("qh-live-strict", true) }}>Strict</Button>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Gentle ignores near-misses and a single dropped word, because speech recognition makes those mistakes too.</p>
              </div>
              <details><summary className="cursor-pointer">What the microphone heard</summary><p dir="rtl" lang="ar" className="mt-2 max-h-28 overflow-auto font-arabic">{heardWords.slice(-40).join(" ") || "—"}</p></details>
              <Button variant="outline" className="w-full" asChild><Link to={`/recite/check${startKey ? `?surah=${pSurah}&from=${pFrom}&to=${pTo || pFrom}` : ""}`}>Record, then check with the AI service</Link></Button>
            </div>
          )}

          {sheet === "summary" && (
            <div className="space-y-3 text-sm">
              {shownMistakes.length === 0 ? (
                <p>No possible mistakes were marked. This does not prove the recitation was perfect, because Tajweed is not checked.</p>
              ) : (
                <>
                  <p>{shownMistakes.length} possible mistake(s) were marked:</p>
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {shownMistakes.map((m) => (
                      <li key={`${m.page}:${m.idx}`} className="flex items-center gap-3 px-3 py-2">
                        <div className="flex-1"><p dir="rtl" lang="ar" className="quran-text text-lg"><QuranText text={m.expected} /></p><p className="text-xs text-muted-foreground">Ayah {m.key} · {m.kind === "missing" ? "skipped" : "heard something different"}</p></div>
                        <Button size="sm" variant="outline" disabled={selected?.id == null} onClick={() => { const k = parseVerseKey(m.key); if (k && selected?.id != null) void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah: k.surah, from: k.ayah, to: k.ayah }) }}><Headphones /> Hear</Button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => setSheet("none")}>Recite again</Button>
                {savedId ? <Button variant="outline" asChild><Link to={`/recite/results/${savedId}`}>Details</Link></Button> : <Button variant="outline" onClick={() => setSheet("none")}>Close</Button>}
              </div>
              <p className="text-xs text-muted-foreground">AI and speech feedback is only a helper, not a religious ruling. Please recite to a qualified teacher.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
