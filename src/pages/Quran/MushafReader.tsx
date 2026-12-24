import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Bookmark, Brain, ChevronLeft, ChevronRight, Headphones, Loader2, Mic, Palette, Play, Rows3, Search, Type, X, ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import AyahMarker from "@/components/quran/AyahMarker"
import { hasSigns, stripSigns } from "@/utils/signs"
import { useSigns } from "@/hooks/useSigns"
import { getTajweed, useTajweed } from "@/hooks/useTajweed"
import TajWord from "@/components/quran/TajWord"
import TajweedLegend from "@/components/quran/TajweedLegend"
import AudioControls from "@/components/audio/AudioControls"
import { useAudio } from "@/components/audio/AudioProvider"
import { usePrefs } from "@/app/prefs"
import { useScript } from "@/hooks/useScript"
import { useAsync } from "@/hooks/useAsync"
import { useReciter } from "@/hooks/useReciter"
import { useReadTracker } from "@/hooks/useReadTracker"
import { getBismillahText, getChapters, getVerseByKey, getVersesByPage, type Script } from "@/services/quran/api"
import { setPosition, toggleBookmark } from "@/services/offline/repo"
import { buildLines, buildRows } from "@/utils/mushaf"
import { swipeDirection, type Pt } from "@/utils/swipe"
import { clampPage, parseVerseKey, toArabicIndic, TOTAL_PAGES } from "@/utils/quran"
import type { Chapter, Verse } from "@/types/quran"

const cache = new Map<string, Verse[]>()
const ckey = (page: number, script: Script) => `${script}:${getTajweed() ? "t" : "p"}:${page}`
async function load(page: number, script: Script): Promise<Verse[]> {
  const k = ckey(page, script)
  const hit = cache.get(k)
  if (hit) return hit
  let v: Verse[]
  if (getTajweed() && script === "madinah") {
    try { v = await getVersesByPage(page, script, true) } catch { v = await getVersesByPage(page, script) } // no Tajweed data from the provider: plain text
  } else v = await getVersesByPage(page, script)
  cache.set(k, v)
  if (cache.size > 40) cache.delete(cache.keys().next().value as string)
  return v
}

type Sheet = "none" | "audio" | "goto" | "verse" | "tajweed"
type Anim = "idle" | "out-next" | "out-prev" | "in-next" | "in-prev"
const OUT_MS = 160
const msg = (e: unknown) => (e instanceof Error ? e.message : "Could not load this page.")

function MushafReaderInner() {
  const { hideSigns } = useSigns()
  const { tajweed, setTajweed } = useTajweed()
  const { page: p } = useParams()
  const page = clampPage(Number(p)) // where we are going
  const nav = useNavigate()
  const audio = useAudio()
  const { prefs } = usePrefs()
  const dark = prefs.theme === "dark"
  const { script, setScript } = useScript()
  const [notice, setNotice] = useState<string | null>(null)
  const { selected } = useReciter()
  const chapters = useAsync(getChapters, [])
  const bism = useAsync(getBismillahText, [])

  // `shown` is the page on screen. It only changes when the next page is ready, so the old page never goes blank.
  const [shown, setShown] = useState<{ page: number; script: Script; verses?: Verse[] }>(() => ({ page, script, verses: cache.get(ckey(page, script)) }))
  const [anim, setAnim] = useState<Anim>("idle")
  const [error, setError] = useState<string | null>(null)
  const [bars, setBars] = useState(false)
  const [sheet, setSheet] = useState<Sheet>("none")
  const [sel, setSel] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [jump, setJump] = useState("")
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [fitPx, setFitPx] = useState(18)
  const [hint, setHint] = useState(() => !localStorage.getItem("qh-mushaf-hint"))
  const area = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const pageEl = useRef<HTMLDivElement>(null)
  const fitCache = useRef(new Map<string, number>())
  const fontsOk = useRef(false)

  const verses = shown.verses
  const shownPage = shown.page

  // Turn the page: animate the old one out while the new one loads, then animate the new one in.
  useEffect(() => {
    let alive = true
    const fetchIt = async (pg: number): Promise<{ verses: Verse[]; used: Script }> => {
      try { return { verses: await load(pg, script), used: script } } catch (e) {
        if (script === "indopak") {
          setNotice("Indo-Pak text is not available from the Quran provider right now. Showing the Madinah script.")
          return { verses: await load(pg, "madinah"), used: "madinah" }
        }
        throw e
      }
    }
    if (script === "madinah") setNotice(null)
    if (shown.page === page) {
      if (shown.verses && shown.script === script) return
      setError(null)
      fetchIt(page).then((r) => alive && setShown({ page, script: r.used, verses: r.verses })).catch((e: unknown) => alive && setError(msg(e)))
      return () => { alive = false }
    }
    const dir = page > shown.page ? "next" : "prev"
    setError(null); setSel(null); setSheet("none")
    setAnim(dir === "next" ? "out-next" : "out-prev")
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const wait = new Promise<void>((r) => setTimeout(r, reduce ? 0 : OUT_MS))
    Promise.all([wait, fetchIt(page)])
      .then(([, r]) => {
        if (!alive) return
        wrap.current?.style.removeProperty("--drag")
        setShown({ page, script: r.used, verses: r.verses })
        setAnim(dir === "next" ? "in-next" : "in-prev")
        setTimeout(() => setAnim((a) => (a.startsWith("in") ? "idle" : a)), 300)
      })
      .catch((e: unknown) => { if (alive) { setError(msg(e)); setAnim("idle") } })
    return () => { alive = false }
  }, [page, script]) // eslint-disable-line react-hooks/exhaustive-deps

  // Warm the neighbouring pages (also saved on the device) so the next swipe is instant.
  useEffect(() => {
    if (!shown.verses) return
    const order = [1, -1, 2, -2, 3].map((d) => shown.page + d).filter((n) => n >= 1 && n <= TOTAL_PAGES)
    const timers = order.map((n, i) => setTimeout(() => void load(n, shown.script).catch(() => undefined), i * 350))
    return () => timers.forEach(clearTimeout)
  }, [shown.page, shown.script, shown.verses])

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const byId = useMemo(() => new Map((chapters.data ?? []).map((c) => [c.id, c] as [number, Chapter])), [chapters.data])
  const lines = useMemo(() => (verses ? buildLines(verses) : null), [verses])
  const rows = useMemo(() => (lines ? buildRows(lines, shownPage, (s) => byId.get(s)?.bismillah_pre ?? false) : null), [lines, shownPage, byId])

  const first = verses?.[0]
  const firstRef = first ? parseVerseKey(first.verse_key) : null
  useReadTracker(verses ? shownPage : null, firstRef?.surah)
  useEffect(() => {
    if (firstRef) void setPosition({ surah: firstRef.surah, ayah: firstRef.ayah, page: shownPage, mode: "mushaf" })
  }, [firstRef?.surah, firstRef?.ayah, shownPage]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fit the font so the widest line exactly fills the screen. Binary search = a handful of measurements, not dozens.
  const fit = useCallback(() => {
    const el = pageEl.current
    if (!el || !rows || size.w === 0) return
    const key = `${shown.script}|${shownPage}|${Math.round(size.w)}`
    let px = fontsOk.current ? fitCache.current.get(key) : undefined
    if (px === undefined) {
      const over = (v: number) => {
        el.style.fontSize = v + "px"
        return [...el.querySelectorAll<HTMLElement>(".mushaf-line")].some((l) => l.scrollWidth > l.clientWidth + 1)
      }
      let lo = 11, hi = 44
      if (!over(hi)) lo = hi
      else while (hi - lo > 0.4) { const mid = (lo + hi) / 2; if (over(mid)) hi = mid; else lo = mid }
      px = lo
      if (fontsOk.current) fitCache.current.set(key, px)
    }
    el.style.fontSize = px * zoom + "px"
    setFitPx((c) => (Math.abs(c - px!) > 0.01 ? px! : c))
  }, [rows, size.w, zoom, shownPage, shown.script])
  useLayoutEffect(() => { fit() }, [fit])
  useEffect(() => {
    let alive = true
    void Promise.all([document.fonts?.load('24px "KFGQPC Hafs"'), document.fonts?.ready]).catch(() => undefined).then(() => {
      if (!alive) return
      fontsOk.current = true
      fitCache.current.clear()
      fit()
    })
    return () => { alive = false }
  }, [fit])

  const go = useCallback((n: number) => nav(`/quran/mushaf/${clampPage(n)}`, { replace: true }), [nav])
  const live = useRef({ go, page, zoom })
  live.current = { go, page, zoom }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return
      if (e.key === "ArrowLeft") live.current.go(live.current.page + 1)
      if (e.key === "ArrowRight") live.current.go(live.current.page - 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Swipe: the page follows your finger straight away, and the turn starts as soon as the swipe is clear.
  useEffect(() => {
    const el = area.current
    if (!el) return
    let start: Pt | null = null
    let done = false
    let drag = 0
    const reset = (smooth: boolean) => {
      const w = wrap.current
      if (!w) return
      w.style.transition = smooth ? "transform 0.18s ease, opacity 0.18s ease" : "none"
      w.style.transform = ""
      w.style.opacity = ""
    }
    const ts = (e: TouchEvent) => { start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; done = false; drag = 0 }
    const tm = (e: TouchEvent) => {
      if (!start || done || live.current.zoom > 1 || e.touches.length !== 1) return
      const now = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      const dx = now.x - start.x
      const dy = now.y - start.y
      const d = swipeDirection(start, now)
      if (d) {
        done = true
        wrap.current?.style.setProperty("--drag", `${drag}px`)
        reset(false)
        live.current.go(live.current.page + (d === "next" ? 1 : -1))
      } else if (wrap.current && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        drag = dx * 0.45
        wrap.current.style.transition = "none"
        wrap.current.style.transform = `translateX(${drag}px)`
        wrap.current.style.opacity = String(1 - Math.min(Math.abs(dx) / 500, 0.3))
      }
    }
    const te = () => { if (!done) reset(true); start = null }
    el.addEventListener("touchstart", ts, { passive: true })
    el.addEventListener("touchmove", tm, { passive: true })
    el.addEventListener("touchend", te)
    el.addEventListener("touchcancel", te)
    return () => { el.removeEventListener("touchstart", ts); el.removeEventListener("touchmove", tm); el.removeEventListener("touchend", te); el.removeEventListener("touchcancel", te) }
  }, [])

  useEffect(() => {
    if (!hint) return
    localStorage.setItem("qh-mushaf-hint", "1")
    const t = setTimeout(() => setHint(false), 6000)
    return () => clearTimeout(t)
  }, [hint])

  // Follow the reciter: when the Ayah being read is on another page, turn to that page.
  const keys = useRef<Set<string>>(new Set())
  keys.current = new Set((verses ?? []).map((v) => v.verse_key))
  const lastKey = useRef<string | null>(null)
  useEffect(() => {
    const k = audio.currentKey
    if (!k || k === lastKey.current) return
    lastKey.current = k
    if (!audio.playing || keys.current.size === 0 || keys.current.has(k)) return
    let alive = true
    getVerseByKey(k).then((v) => { if (alive && v.page_number !== live.current.page) live.current.go(v.page_number) }).catch(() => undefined)
    return () => { alive = false }
  }, [audio.currentKey, audio.playing])

  const selRef = sel ? parseVerseKey(sel) : null
  const selVerse = verses?.find((v) => v.verse_key === sel)
  const title = firstRef ? byId.get(firstRef.surah)?.name_simple ?? `Surah ${firstRef.surah}` : ""
  const arabicSurah = firstRef ? byId.get(firstRef.surah)?.name_arabic ?? "" : ""

  const rowCount = rows?.length ?? 15
  const naturalH = rowCount * fitPx * zoom * (shown.script === "indopak" ? 3 : 2.1)
  const availH = Math.max(0, size.h - 8)
  const pageH = shownPage <= 2 ? Math.min(availH, naturalH * 1.4) : Math.max(availH, naturalH)
  const turning = page !== shownPage

  const paper = dark ? "#14231D" : "#FFF8E6"
  const ink = dark ? "#F2EBD3" : "#111111"
  const muted = dark ? "#9DB0A6" : "#6B7A72"
  const wordCls = (key: string) =>
    audio.currentKey === key ? (dark ? "bg-[#8A7418]/70" : "bg-[#FFE066]/85")
      : sel === key ? (dark ? "bg-[#3C4F46]" : "bg-[#EFE6C8]") : ""
  const vars = {
    "--page-paper": paper, "--ayah-ring": dark ? "#7FC8A0" : "#2F7D5B", "--ayah-fill": dark ? "#1D3A2E" : "#E4F1E8", "--ayah-num": dark ? "#CDE9D8" : "#1B4D38", "--chip-bg": dark ? "#1D3A2E" : "#E4F1E8",
    "--banner-bg": dark ? "#1F3A30" : "#E4F1E8", "--banner-line": dark ? "#3E7A5C" : "#8FC4A8",
    background: paper, color: ink,
  } as CSSProperties

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={vars}>
      <div onClick={() => setBars((b) => !b)} dir="rtl" className="flex shrink-0 items-center justify-between px-4 pb-1 pt-[calc(0.4rem+env(safe-area-inset-top))] font-arabic text-sm" style={{ color: muted }}>
        <span className="rounded-full px-3 py-0.5" style={{ background: "var(--chip-bg)" }}>{first ? `الجزء ${toArabicIndic(first.juz_number)}` : "\u00a0"}</span>
        <span className="rounded-full px-3 py-0.5" style={{ background: "var(--chip-bg)" }}>{arabicSurah ? `سورة ${arabicSurah}` : "\u00a0"}</span>
      </div>

      {notice && <div className="mx-3 mb-1 rounded bg-[#EFE6C8] px-3 py-1 text-xs text-[#5A4A1A]">{notice}</div>}

      <div ref={area} className={`relative min-h-0 flex-1 overscroll-contain ${zoom > 1 ? "overflow-auto" : "overflow-y-auto overflow-x-hidden"}`}
        style={{ touchAction: zoom > 1 ? "pan-x pan-y" : "pan-y", perspective: 1400 }}
        onClick={() => { if (sheet === "none") { setBars((b) => !b); setSel(null) } else setSheet("none") }}>
        {error && (
          <div role="alert" className="mx-auto mt-16 flex max-w-xs flex-col items-center gap-3 text-center text-sm">
            <p>{error}</p>
            <Button onClick={() => { cache.delete(ckey(page, script)); setError(null); void load(page, script).then((v) => setShown({ page, script, verses: v })).catch((e: unknown) => setError(msg(e))) }}>Try again</Button>
          </div>
        )}
        {!verses && !error && (
          <div className="mx-auto mt-6 w-full max-w-md space-y-3 px-4" aria-label="Loading page" role="status">
            {Array.from({ length: 15 }, (_, i) => <div key={i} className="h-5 animate-pulse rounded bg-black/5 dark:bg-white/10" />)}
          </div>
        )}

        {verses && (
          <div ref={wrap} className={anim === "idle" ? "" : `qh-${anim}`} style={{ width: zoom > 1 ? `${zoom * 100}%` : "100%", willChange: "transform, opacity" }}>
            <div ref={pageEl} lang="ar" className={`quran-text select-none px-2 ${shown.script === "indopak" ? "script-indopak" : ""}`}
              style={{ height: pageH, lineHeight: shown.script === "indopak" ? 2.1 : 1.6, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`, alignContent: shownPage <= 2 ? "center" : undefined }}>
              {rows ? rows.map((r, i) => {
                if (r.kind === "empty") return <div key={i} />
                if (r.kind === "banner") return <Banner key={i} ch={byId.get(r.surah)} bism={r.withBism ? bism.data : undefined} />
                if (r.kind === "bism") return <div key={i} className="flex items-center justify-center" style={{ fontSize: "0.95em" }}>{bism.data}</div>
                const centered = r.line.words.length <= 3
                return (
                  <div key={i} className="flex flex-col justify-center">
                    {r.bannerAbove && <Banner ch={byId.get(r.bannerAbove)} />}
                    <div className={`mushaf-line items-center ${centered ? "centered" : ""}`}>
                      {r.line.words.map((w, k) => (
                        <span key={k} className={`rounded-[3px] ${centered ? "" : "text-center"} ${wordCls(w.key)} ${!hideSigns && hasSigns(w.text) ? "qh-alt" : ""}`} style={centered ? undefined : { flex: "1 1 auto" }}
                          onClick={(e) => { e.stopPropagation(); setSel(w.key); setSheet("verse"); setBars(false) }}>
                          {w.end ? <AyahMarker n={w.verse} /> : hideSigns ? stripSigns(w.text) : <TajWord text={w.text} tj={w.tj} on={tajweed} />}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              }) : (
                <p className="row-span-full text-justify" dir="rtl">
                  {verses.map((v) => <span key={v.id} onClick={(e) => { e.stopPropagation(); setSel(v.verse_key); setSheet("verse") }} className={wordCls(v.verse_key)}>{v.text_uthmani}<AyahMarker n={v.verse_number} /> </span>)}
                </p>
              )}
            </div>
          </div>
        )}

        {turning && !error && (
          <div className="qh-late pointer-events-none absolute inset-x-0 top-1/2 flex justify-center" role="status" aria-label="Opening page">
            <span className="flex items-center gap-2 rounded-full bg-[#123D32]/90 px-4 py-2 text-xs text-[#F7F4EA]"><Loader2 className="size-4 animate-spin" />Opening page {page}…</span>
          </div>
        )}
      </div>

      <div onClick={() => setBars((b) => !b)} className="shrink-0 pb-[calc(0.4rem+env(safe-area-inset-bottom))] pt-1 text-center font-arabic text-base" style={{ color: muted }} aria-label={`Page ${shownPage}`}>
        <span className="rounded-full px-4 py-0.5" style={{ background: "var(--chip-bg)" }}>{toArabicIndic(shownPage)}</span>
      </div>

      {hint && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center px-6">
          <span className="rounded-full bg-[#123D32]/90 px-4 py-2 text-center text-xs text-[#F7F4EA]">Swipe right for the next page · tap a blank spot for the menu</span>
        </div>
      )}

      {bars && (
        <>
          <div className="absolute inset-x-0 top-0 flex items-center gap-1 bg-[#123D32] px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-[#F7F4EA] shadow-lg" onClick={(e) => e.stopPropagation()}>
            <button aria-label="Back to Quran" onClick={() => nav("/quran")} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ArrowLeft className="size-5" /></button>
            <p className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title} · Page {shownPage}</p>
            <button aria-label="Smaller text" onClick={() => setZoom((z) => Math.max(1, +(z - 0.15).toFixed(2)))} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ZoomOut className="size-5" /></button>
            <button aria-label="Switch Quran script" onClick={() => setScript(script === "indopak" ? "madinah" : "indopak")} className="grid size-10 place-items-center rounded-full active:bg-white/10"><Type className="size-5" /></button>
            <button aria-label="Larger text" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ZoomIn className="size-5" /></button>
            {firstRef && <Link aria-label="Open flexible reader" to={`/quran/surah/${firstRef.surah}?ayah=${firstRef.ayah}`} className="grid size-10 place-items-center rounded-full active:bg-white/10"><Rows3 className="size-5" /></Link>}
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-[#123D32] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 text-[#F7F4EA] shadow-lg" onClick={(e) => e.stopPropagation()}>
            <input aria-label="Go to page" type="range" dir="rtl" min={1} max={TOTAL_PAGES} value={page} onChange={(e) => go(Number(e.target.value))} className="w-full accent-[#D4AF67]" />
            <div className="mt-2 flex items-center justify-between">
              <button aria-label="Next page" disabled={page >= TOTAL_PAGES} onClick={() => go(page + 1)} className="grid size-11 place-items-center rounded-full bg-white/10 active:bg-white/20 disabled:opacity-40"><ChevronLeft className="size-6" /></button>
              <div className="flex flex-1 justify-around">
                <button onClick={() => { setSheet("audio"); setBars(false) }} className="flex flex-col items-center gap-1 text-xs"><Headphones className="size-5" />Listen</button>
                <button onClick={() => { setSheet("goto"); setBars(false) }} className="flex flex-col items-center gap-1 text-xs"><Search className="size-5" />Go to page</button>
                <button disabled={!firstRef} onClick={() => firstRef && void toggleBookmark({ surah: firstRef.surah, ayah: firstRef.ayah, page: shownPage })} className="flex flex-col items-center gap-1 text-xs"><Bookmark className="size-5" />Bookmark</button>
                <button onClick={() => { setSheet("tajweed"); setBars(false) }} className="flex flex-col items-center gap-1 text-xs"><Palette className="size-5" />Tajweed</button>
              </div>
              <button aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-11 place-items-center rounded-full bg-white/10 active:bg-white/20 disabled:opacity-40"><ChevronRight className="size-6" /></button>
            </div>
          </div>
        </>
      )}

      {sheet !== "none" && (
        <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-card-foreground shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-medium">{sheet === "audio" ? "Listen from this page" : sheet === "goto" ? "Go to page" : sheet === "tajweed" ? "Tajweed colours" : `Ayah ${sel}`}</p>
            <button aria-label="Close" onClick={() => { setSheet("none"); setSel(null) }} className="grid size-9 place-items-center rounded-full bg-secondary"><X className="size-4" /></button>
          </div>
          {sheet === "audio" && firstRef && <AudioControls surah={firstRef.surah} from={firstRef.ayah} />}
          {sheet === "tajweed" && <TajweedLegend on={tajweed} onToggle={setTajweed} />}
          {sheet === "goto" && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(jump); if (Number.isInteger(n) && n >= 1 && n <= TOTAL_PAGES) { go(n); setJump(""); setSheet("none") } }}>
              <Input autoFocus inputMode="numeric" aria-label="Page number" placeholder="1 – 604" value={jump} onChange={(e) => setJump(e.target.value)} />
              <Button type="submit">Go</Button>
            </form>
          )}
          {sheet === "verse" && selRef && (
            <div className="grid grid-cols-4 gap-2 text-xs">
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" disabled={!selected || selected.id === null}
                onClick={() => selected?.id != null && void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah: selRef.surah, from: selRef.ayah })}><Play />Play from here</Button>
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" onClick={() => void toggleBookmark({ surah: selRef.surah, ayah: selRef.ayah, page: selVerse?.page_number ?? shownPage })}><Bookmark />Save</Button>
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" asChild><Link to={`/hifz/practice?surah=${selRef.surah}&from=${selRef.ayah}&to=${selRef.ayah}`}><Brain />Memorize</Link></Button>
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" asChild><Link to={`/recite?surah=${selRef.surah}&from=${selRef.ayah}&to=${selRef.ayah}`}><Mic />Recite</Link></Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Surah banner: order on the right, name in the middle, Ayah count on the left. Soft tan, no heavy lines. */
function Banner({ ch, bism }: { ch?: Chapter; bism?: string }) {
  return (
    <div className="my-auto" dir="rtl">
      <div className="flex items-center justify-between rounded-lg px-3 py-0.5"
        style={{ background: "var(--banner-bg)", border: "1px solid var(--banner-line)", margin: "0 4px", fontSize: "0.82em", lineHeight: 1.55 }}>
        <span style={{ fontSize: "0.62em" }}>{ch ? `ترتيبها ${toArabicIndic(ch.id)}` : ""}</span>
        <span className="font-semibold">{ch ? `سورة ${ch.name_arabic}` : ""}</span>
        <span style={{ fontSize: "0.62em" }}>{ch ? `آياتها ${toArabicIndic(ch.verses_count)}` : ""}</span>
      </div>
      {bism && <div className="text-center" style={{ fontSize: "0.85em" }}>{bism}</div>}
    </div>
  )
}

/** Turning Tajweed colours on or off starts a fresh reader, so the page reloads with the right data. */
export default function MushafReader() {
  const { tajweed } = useTajweed()
  return <MushafReaderInner key={tajweed ? "tajweed" : "plain"} />
}
