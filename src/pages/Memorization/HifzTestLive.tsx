import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, Headphones, Mic, Settings2, Square, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import MushafPage from "@/components/quran/MushafPage"
import { useAudio } from "@/components/audio/AudioProvider"
import { usePrefs } from "@/app/prefs"
import { useAsync } from "@/hooks/useAsync"
import { useReciter } from "@/hooks/useReciter"
import { useTajweed } from "@/hooks/useTajweed"
import { speechSupported, useSpeech } from "@/hooks/useSpeech"
import { getBismillahText, getChapters, getVerseByKey, getVersesByPage } from "@/services/quran/api"
import { confirmMemorized, startItem } from "@/services/offline/repo"
import { alignPrefix, confirmedMistakes, type WordState } from "@/utils/liveAlign"
import { normalizeWord, tokenize } from "@/utils/arabic"
import { buildLines, buildRows, type Row } from "@/utils/mushaf"
import { countRuns, MAX_MISTAKES } from "@/utils/memTest"
import { rulesIn } from "@/utils/tajweed"
import { parseVerseKey, TOTAL_PAGES } from "@/utils/quran"
import type { Verse } from "@/types/quran"

interface RefWord { ri: number; wi: number; key: string; norm: string; text: string }
type Phase = "idle" | "listening" | "fixing" | "failed" | "passed" | "stopped"

const flag = (k: string, d: boolean) => { const v = localStorage.getItem(k); return v === null ? d : v === "1" }
const MAX_TRIES = 3

/**
 * The Hifz test on Mushaf pages. The passage is hidden; a word appears when it is recited correctly.
 * A mistake is shown in red and the person cannot go past it until it is recited correctly (then it turns green).
 * More than MAX_MISTAKES mistakes on a page means the page must be repeated.
 */
export default function HifzTestLive() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const audio = useAudio()
  const { prefs } = usePrefs()
  const dark = prefs.theme === "dark"
  const { selected } = useReciter()
  const chapters = useAsync(getChapters, [])
  const bism = useAsync(getBismillahText, [])
  const byId = useMemo(() => new Map((chapters.data ?? []).map((c) => [c.id, c])), [chapters.data])

  const surah = Number(sp.get("surah")) || 0
  const from = Number(sp.get("from")) || 0
  const to = Number(sp.get("to")) || from
  const valid = surah >= 1 && surah <= 114 && from >= 1 && to >= from
  const startKey = `${surah}:${from}`
  const endKey = `${surah}:${to}`
  const inPassage = useCallback((key: string) => { const k = parseVerseKey(key); return !!k && k.surah === surah && k.ayah >= from && k.ayah <= to }, [surah, from, to])

  const [page, setPage] = useState<number | null>(null)
  const [startPage, setStartPage] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<{ page: number; verses: Verse[]; tj: boolean } | null>(null)
  const { tajweed, setTajweed } = useTajweed("test")
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [heardText, setHeardText] = useState("")
  const [baseline, setBaseline] = useState(0)
  const [startIdx, setStartIdx] = useState(0)
  const [frozen, setFrozen] = useState<WordState[]>([])
  const [red, setRed] = useState<number[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [sheet, setSheet] = useState<"none" | "settings" | "consent" | "result">("none")
  const [strict, setStrict] = useState(() => flag("qh-live-strict", false))
  const [tries, setTries] = useState(0)
  const [fixKeyNow, setFixKeyNow] = useState<string | null>(null)
  const redRef = useRef<number[]>([])
  const fix = useRef<{ first: number; ayahFirst: number } | null>(null)
  const lastFixed = useRef<number | null>(null)

  useEffect(() => {
    if (!valid) return
    let alive = true
    getVerseByKey(startKey).then((v) => { if (alive) { setPage(v.page_number); setStartPage(v.page_number) } }).catch(() => alive && setLoadErr("Could not find the start of this passage."))
    return () => { alive = false }
  }, [valid, startKey])

  useEffect(() => {
    if (page === null) return
    let alive = true
    setLoadErr(null)
    ;(async () => {
      if (tajweed) {
        try { return { verses: await getVersesByPage(page, "madinah", true), tj: true } } catch { /* the provider has no Tajweed data: carry on without colours */ }
      }
      return { verses: await getVersesByPage(page), tj: false }
    })().then((r) => alive && setLoaded({ page, ...r })).catch((e: unknown) => alive && setLoadErr(e instanceof Error ? e.message : "Could not load this page."))
    return () => { alive = false }
  }, [page, tajweed])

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
        if (w.end || !inPassage(w.key)) return
        const norm = normalizeWord(w.text)
        if (!norm) return
        const i = ref.length
        ref.push({ ri, wi, key: w.key, norm, text: w.text.split("\u00a0")[0] })
        idxAt.set(`${ri}:${wi}`, i)
        if (!firstOf.has(w.key)) firstOf.set(w.key, i)
        lastOf.set(w.key, i)
      })
    })
    return { rows, ref, idxAt, firstOf, lastOf }
  }, [loaded, byId, inPassage])
  const refWords = layout?.ref ?? []
  const refNorms = useMemo(() => refWords.map((r) => r.norm), [refWords])
  const isFinalPage = !!layout?.lastOf.has(endKey)

  const speech = useSpeech({ onText: setHeardText, onError: (m) => { setErr(m); setPhase("idle") } })
  const heardWords = useMemo(() => tokenize(heardText), [heardText])
  const al = useMemo(() => alignPrefix(refNorms.slice(startIdx), heardWords.slice(baseline)), [refNorms, startIdx, heardWords, baseline])
  const states: WordState[] = useMemo(
    () => refWords.map((_, i) => (i < startIdx ? frozen[i] ?? "pending" : al.states[i - startIdx] ?? "pending")),
    [refWords, startIdx, frozen, al]
  )
  const progress = startIdx + al.progress
  const mode = strict ? "strict" : "exam"
  const tolerance = refWords.length >= 6 ? 1 : 0
  const endReached = isFinalPage && refWords.length > 0 && progress >= refWords.length - tolerance

  // A mistake stops the test at that place. It must be recited correctly before going on.
  useEffect(() => {
    if (phase !== "listening" || !loaded || !layout) return
    const abs = confirmedMistakes(al, mode, endReached).map((r) => r + startIdx)
    if (abs.length === 0) return
    const merged = [...new Set([...redRef.current, ...abs])]
    redRef.current = merged
    setRed(merged)
    speech.abort()
    if (countRuns(merged) > MAX_MISTAKES) { setPhase("failed"); setSheet("result"); return }
    const first = Math.min(...abs)
    lastFixed.current === first ? setTries((t) => t + 1) : setTries(1)
    lastFixed.current = first
    fix.current = { first, ayahFirst: layout.firstOf.get(refWords[first].key) ?? first }
    setFixKeyNow(refWords[first].key)
    setPhase("fixing")
  }, [al]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== "listening" || !endReached) return
    if (confirmedMistakes(al, mode, true).length === 0) { speech.abort(); setPhase("passed"); setSheet("result") }
  }, [al, phase, endReached]) // eslint-disable-line react-hooks/exhaustive-deps

  // when the page is finished, go to the next page of the passage
  useEffect(() => {
    if (phase !== "listening" || !loaded || isFinalPage || refWords.length === 0) return
    if (progress >= refWords.length && loaded.page < TOTAL_PAGES) {
      setBaseline(heardWords.length)
      setStartIdx(0)
      setFrozen([])
      redRef.current = []
      setRed([])
      lastFixed.current = null
      setPage(loaded.page + 1)
    }
  }, [progress, phase, loaded, isFinalPage, refWords.length]) // eslint-disable-line react-hooks/exhaustive-deps

  function begin() {
    setErr(null)
    if (!speechSupported()) return setErr("This browser cannot listen. Please use Chrome on Android.")
    if (!window.isSecureContext) return setErr("The microphone only works on a secure page. Open the app with https:// or through localhost.")
    if (!flag("qh-live-consent", false)) return setSheet("consent")
    if (!layout?.rows) return setErr("This page has no line layout, so it cannot be followed.")
    setSheet("none")
    redRef.current = []
    setRed([])
    setTries(0)
    lastFixed.current = null
    setHeardText("")
    setBaseline(0)
    setFrozen([])
    setStartIdx(0)
    setPhase("listening")
    speech.start(true)
  }

  function tryAgain() {
    const f = fix.current
    if (!f) return
    audio.stop()
    setFrozen(states.slice(0, f.ayahFirst))
    setStartIdx(f.ayahFirst)
    setBaseline(heardWords.length)
    setPhase("listening")
    speech.start(false)
  }

  function hear() {
    const f = fix.current
    const k = f ? parseVerseKey(refWords[f.first].key) : null
    if (k && selected?.id != null) void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah: k.surah, from: k.ayah, to: k.ayah })
  }

  function stop() { speech.abort(); audio.stop(); setPhase("stopped"); setSheet("result") }

  function repeatPage() {
    redRef.current = []
    setRed([])
    setTries(0)
    lastFixed.current = null
    setFrozen([])
    setStartIdx(0)
    setHeardText("")
    setBaseline(0)
    setPhase("idle")
    setSheet("none")
  }

  async function save() {
    const item = await startItem(surah, from, to)
    await confirmMemorized(item.id)
    nav("/hifz")
  }

  const redSet = useMemo(() => new Set(red), [red])
  const fixRules = useMemo(() => {
    if (!layout?.rows || !fixKeyNow) return []
    const tjs: (import("@/types/quran").Seg[] | undefined)[] = []
    layout.rows.forEach((r) => { if (r.kind === "line") r.line.words.forEach((w) => { if (w.key === fixKeyNow && !w.end) tjs.push(w.tj) }) })
    return rulesIn(tjs)
  }, [layout, fixKeyNow])
  const revealAll = phase === "failed" || phase === "stopped" || phase === "passed"
  const isRevealed = (ri: number, wi: number): boolean => {
    const idx = layout?.idxAt.get(`${ri}:${wi}`)
    return idx !== undefined && (revealAll || states[idx] === "ok")
  }
  const wordClass = (ri: number, wi: number, isEnd: boolean): string => {
    const idx = layout?.idxAt.get(`${ri}:${wi}`)
    if (isEnd) return ""
    if (idx === undefined) return revealAll ? "" : dark ? "bg-[#1D3A2E] text-transparent" : "bg-[#EDE7D3] text-transparent" // not part of the test: also hidden
    const wasRed = redSet.has(idx)
    if (wasRed && states[idx] !== "ok") return dark ? "bg-[#7A3326] text-[#FFE3DA] underline decoration-wavy" : "bg-[#FFC9B8] text-[#7A2415] underline decoration-[#C2412D] decoration-wavy"
    if (wasRed) return dark ? "bg-[#2E7A52]" : "bg-[#A9DDB9]"
    if (states[idx] === "ok") return dark ? "bg-[#1F4A38]" : "bg-[#DDEFE3]"
    if (revealAll) return ""
    return dark ? "bg-[#25564A] text-transparent" : "bg-[#DDD6BF] text-transparent"
  }

  const paper = dark ? "#14231D" : "#FFF8E6"
  const vars = {
    "--page-paper": paper, "--ayah-ring": dark ? "#7FC8A0" : "#2F7D5B", "--ayah-fill": dark ? "#1D3A2E" : "#E4F1E8", "--ayah-num": dark ? "#CDE9D8" : "#1B4D38",
    "--banner-bg": dark ? "#1F3A30" : "#E4F1E8", "--banner-line": dark ? "#3E7A5C" : "#8FC4A8", background: paper, color: dark ? "#F2EBD3" : "#111111",
  } as CSSProperties
  const runs = countRuns(red)
  const fixKey = fix.current ? refWords[fix.current.first]?.key : null
  const status =
    phase === "idle" ? `The text is hidden. Tap the microphone and recite from Ayah ${from}.`
      : phase === "listening" ? "Listening… recite from memory."
        : phase === "fixing" ? `Mistake in Ayah ${fixKey ?? ""}. The correct word is shown in red. Recite the Ayah again to go on.`
          : phase === "failed" ? `More than ${MAX_MISTAKES} mistakes on this page.` : phase === "passed" ? "Passed." : "Stopped."

  if (!valid) return <div className="p-6 text-center text-sm">Choose a passage first. <Link className="underline" to="/hifz/practice">Go to practice</Link></div>

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={vars}>
      <div className="flex shrink-0 items-center gap-1 bg-[#123D32] px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-[#F7F4EA]">
        <button aria-label="Back" onClick={() => { speech.abort(); audio.stop(); nav(-1) }} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ArrowLeft className="size-5" /></button>
        <p className="min-w-0 flex-1 truncate text-center text-sm font-medium">Hifz test · {byId.get(surah)?.name_simple ?? `Surah ${surah}`} {from}–{to} · Page {loaded?.page ?? ""}</p>
        <button aria-label="Settings" onClick={() => setSheet("settings")} className="grid size-10 place-items-center rounded-full active:bg-white/10"><Settings2 className="size-5" /></button>
      </div>

      {loadErr && <div role="alert" className="m-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{loadErr}</div>}
      {!layout && !loadErr && <div className="m-6 text-center text-sm text-muted-foreground" role="status">Loading the page…</div>}
      {layout && !layout.rows && <div className="m-6 text-center text-sm">The line layout for this page is not available, so the test cannot follow it.</div>}
      {layout?.rows && loaded && <MushafPage rows={layout.rows} page={loaded.page} byId={byId} bism={revealAll ? bism.data : ""} wordClass={(ri, wi, w) => wordClass(ri, wi, w.end)} showTajweed={(ri, wi) => loaded.tj && isRevealed(ri, wi)} />}

      <div className="shrink-0 bg-[#123D32] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 text-[#F7F4EA]">
        {err && <p role="alert" className="mb-2 rounded-lg bg-white/15 px-3 py-2 text-xs">{err}</p>}
        <div className="mb-2 flex items-start justify-between gap-3 text-xs text-[#F7F4EA]/85">
          <p aria-live="polite" className="flex-1">{status}</p>
          <p className={`shrink-0 ${runs > MAX_MISTAKES ? "text-[#FFB4A2]" : ""}`}>Mistakes: {Math.min(runs, MAX_MISTAKES + 1)}/{MAX_MISTAKES}</p>
        </div>

        {phase === "fixing" && fixRules.length > 0 && (
          <div className="mb-2 rounded-lg bg-white/10 px-3 py-2 text-xs">
            <p className="mb-1 font-medium">Tajweed in this Ayah, take care of:</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {fixRules.map((r) => <span key={r.key} className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: r.color }} />{r.en}</span>)}
            </div>
            <p className="mt-1 text-[#F7F4EA]/70">Press Hear it and listen to how the reciter applies them.</p>
          </div>
        )}
        {phase === "fixing" ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="border-white/30 bg-transparent text-[#F7F4EA] hover:bg-white/10" onClick={hear} disabled={selected?.id == null}><Headphones /> Hear it</Button>
            <Button variant="gold" onClick={tryAgain}><Mic /> Recite again</Button>
            {tries >= MAX_TRIES && <Button className="col-span-2" variant="ghost" onClick={() => { setPhase("failed"); setSheet("result") }}>I cannot get it right: repeat this page</Button>}
          </div>
        ) : (
          <div className="flex items-center justify-center">
            {phase === "listening" ? (
              <button aria-label="Stop the test" onClick={stop} className="grid size-14 animate-pulse place-items-center rounded-full bg-[#C2412D] text-white shadow"><Square className="size-5" /></button>
            ) : (
              <button aria-label="Start reciting" onClick={() => (phase === "idle" ? begin() : setSheet("result"))} disabled={!layout?.rows} className="grid size-14 place-items-center rounded-full bg-[#D4AF67] text-[#123D32] shadow active:brightness-95 disabled:opacity-50"><Mic className="size-6" /></button>
            )}
          </div>
        )}
      </div>

      {sheet !== "none" && (
        <div className="absolute inset-x-0 bottom-0 z-10 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-card-foreground shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-medium">{sheet === "settings" ? "Test settings" : sheet === "consent" ? "Before you start" : phase === "passed" ? "You passed" : phase === "failed" ? "Repeat this page" : "Test stopped"}</p>
            <button aria-label="Close" onClick={() => setSheet("none")} className="grid size-9 place-items-center rounded-full bg-secondary"><X className="size-4" /></button>
          </div>

          {sheet === "consent" && (
            <div className="space-y-3 text-sm">
              <p>The test listens through your browser’s speech recognition. On Chrome this is Google’s service, so <b>your voice is sent to that service</b>. This app does not record or store it.</p>
              <Button className="w-full" onClick={() => { localStorage.setItem("qh-live-consent", "1"); setSheet("none"); begin() }}>I understand, start</Button>
            </div>
          )}

          {sheet === "settings" && (
            <div className="space-y-3 text-sm">
              <label className="flex items-center justify-between gap-3"><span>Strict (also marks close-sounding words)</span><input type="checkbox" checked={strict} onChange={(e) => { setStrict(e.target.checked); localStorage.setItem("qh-live-strict", e.target.checked ? "1" : "0") }} /></label>
              <label className="flex items-center justify-between gap-3"><span>Tajweed colours on words you have recited</span><input type="checkbox" checked={tajweed} onChange={(e) => setTajweed(e.target.checked)} /></label>
              <p className="text-xs text-muted-foreground">The colours show where Tajweed rules apply (ghunnah, idgham, iqlab, ikhfa, qalqalah, the madds and more). The test checks which words you said. It cannot hear whether you apply Tajweed (articulation, madd length, ghunnah and so on), because speech recognition returns words only. Please also recite to a qualified teacher.</p>
              {tajweed && loaded && !loaded.tj && <p className="text-xs text-destructive">The Quran provider is not supplying Tajweed colours right now.</p>}
              <details><summary className="cursor-pointer">What the microphone heard</summary><p dir="rtl" lang="ar" className="mt-2 max-h-28 overflow-auto font-arabic">{heardWords.slice(-40).join(" ") || "—"}</p></details>
            </div>
          )}

          {sheet === "result" && phase === "passed" && (
            <div className="space-y-3 text-sm">
              <p>You recited the whole passage and corrected every mistake ({runs} mistake{runs === 1 ? "" : "s"} on the last page).</p>
              <p className="text-muted-foreground">Save it as memorized and it will come back for revision tomorrow. This checks words only, not Tajweed.</p>
              <div className="grid gap-2"><Button onClick={() => void save()}>Save as memorized</Button><Button variant="outline" onClick={() => { repeatPage(); if (startPage !== null) setPage(startPage) }}>Test again</Button></div>
            </div>
          )}

          {sheet === "result" && phase === "failed" && (
            <div className="space-y-3 text-sm">
              <p>There were more than {MAX_MISTAKES} mistakes on this page, so you need to repeat it. The words are shown again so you can read them.</p>
              <div className="grid gap-2">
                <Button asChild variant="outline"><Link to={`/hifz/practice?surah=${surah}&from=${from}&to=${to}`}>Read and practise first</Link></Button>
                <Button onClick={repeatPage}>Repeat this page</Button>
              </div>
            </div>
          )}

          {sheet === "result" && phase === "stopped" && (
            <div className="space-y-3 text-sm">
              <p>The test was stopped before the end, so it is not passed.</p>
              <div className="grid gap-2"><Button onClick={repeatPage}>Start this page again</Button><Button variant="outline" asChild><Link to={`/hifz/practice?surah=${surah}&from=${from}&to=${to}`}>Back to practice</Link></Button></div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
