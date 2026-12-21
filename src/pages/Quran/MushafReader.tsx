import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Bookmark, Brain, ChevronLeft, ChevronRight, Headphones, Mic, Play, Rows3, Search, X, ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import AyahMarker from "@/components/quran/AyahMarker"
import AudioControls from "@/components/audio/AudioControls"
import { useAudio } from "@/components/audio/AudioProvider"
import { usePrefs } from "@/app/prefs"
import { useAsync } from "@/hooks/useAsync"
import { useReciter } from "@/hooks/useReciter"
import { useReadTracker } from "@/hooks/useReadTracker"
import { getBismillahText, getChapters, getVerseByKey, getVersesByPage } from "@/services/quran/api"
import { setPosition, toggleBookmark } from "@/services/offline/repo"
import { buildLines, buildRows } from "@/utils/mushaf"
import { swipeDirection, type Pt } from "@/utils/swipe"
import { clampPage, parseVerseKey, toArabicIndic, TOTAL_PAGES } from "@/utils/quran"
import type { Chapter, Verse } from "@/types/quran"

const RED = "#B3342B"
const cache = new Map<number, Verse[]>()
async function load(page: number): Promise<Verse[]> {
  const hit = cache.get(page)
  if (hit) return hit
  const v = await getVersesByPage(page)
  cache.set(page, v)
  if (cache.size > 12) cache.delete(cache.keys().next().value as number)
  return v
}

/** Ornamental border tile, drawn as an SVG so it needs no image file. */
function frameTile(dark: boolean): string {
  const c = dark
    ? { bg: "#3A2323", a: "#D4AF67", b: "#14231D", d: "#8C6B2A" }
    : { bg: "#F2C7C0", a: RED, b: "#FFF3DA", d: "#8E1F1F" }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><rect width='16' height='16' fill='${c.bg}'/><path d='M8 1 15 8 8 15 1 8Z' fill='${c.a}'/><path d='M8 4.5 11.5 8 8 11.5 4.5 8Z' fill='${c.b}'/><circle cx='8' cy='8' r='1.3' fill='${c.d}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

type Sheet = "none" | "audio" | "goto" | "verse"

export default function MushafReader() {
  const { page: p } = useParams()
  const page = clampPage(Number(p))
  const nav = useNavigate()
  const audio = useAudio()
  const { prefs } = usePrefs()
  const dark = prefs.theme === "dark"
  const { selected } = useReciter()
  const chapters = useAsync(getChapters, [])
  const bism = useAsync(getBismillahText, [])
  const [verses, setVerses] = useState<Verse[] | undefined>(cache.get(page))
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
  const pageEl = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    setError(null)
    setSel(null)
    setSheet("none")
    const hit = cache.get(page)
    if (hit) setVerses(hit)
    else {
      setVerses(undefined)
      load(page).then((v) => live && setVerses(v)).catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load this page."))
    }
    for (const n of [page + 1, page - 1]) if (n >= 1 && n <= TOTAL_PAGES) void load(n).catch(() => undefined)
    return () => { live = false }
  }, [page])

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
  const rows = useMemo(() => (lines ? buildRows(lines, page, (s) => byId.get(s)?.bismillah_pre ?? false) : null), [lines, page, byId])

  const first = verses?.[0]
  const firstRef = first ? parseVerseKey(first.verse_key) : null
  useReadTracker(verses ? page : null, firstRef?.surah)
  useEffect(() => {
    if (firstRef) void setPosition({ surah: firstRef.surah, ayah: firstRef.ayah, page, mode: "mushaf" })
  }, [firstRef?.surah, firstRef?.ayah, page]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fit the font so the widest line exactly fills the screen width.
  const fit = useCallback(() => {
    const el = pageEl.current
    if (!el || !rows || size.w === 0) return
    let px = 44
    el.style.fontSize = px + "px"
    const over = () => [...el.querySelectorAll<HTMLElement>(".mushaf-line")].some((l) => l.scrollWidth > l.clientWidth + 1)
    while (px > 11 && over()) { px -= 0.5; el.style.fontSize = px + "px" }
    el.style.fontSize = px * zoom + "px"
    setFitPx((c) => (Math.abs(c - px) > 0.01 ? px : c))
  }, [rows, size.w, zoom])
  useLayoutEffect(() => { fit(); void document.fonts?.ready.then(fit) }, [fit])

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

  // Swipe: decided while the finger moves, so it works even if the browser later cancels the touch.
  useEffect(() => {
    const el = area.current
    if (!el) return
    let start: Pt | null = null
    let done = false
    const ts = (e: TouchEvent) => { start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; done = false }
    const tm = (e: TouchEvent) => {
      if (!start || done || live.current.zoom > 1 || e.touches.length !== 1) return
      const d = swipeDirection(start, { x: e.touches[0].clientX, y: e.touches[0].clientY })
      if (d) { done = true; live.current.go(live.current.page + (d === "next" ? 1 : -1)) }
    }
    const te = () => { start = null }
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
  const naturalH = rowCount * fitPx * zoom * 2.1
  const availH = Math.max(0, size.h - 24)
  const pageH = page <= 2 ? Math.min(availH, naturalH * 1.4) : Math.max(availH, naturalH)

  const paper = dark ? "#14231D" : "#FFF8E6"
  const ink = dark ? "#F2EBD3" : "#111111"
  const wordCls = (key: string) =>
    audio.currentKey === key ? (dark ? "bg-[#8A7418]/70" : "bg-[#FFE066]/85")
      : sel === key ? (dark ? "bg-[#5A3A3A]" : "bg-[#F4CFC9]/80") : ""
  const vars = { "--page-paper": paper, "--banner-bg": dark ? "#3B2A2A" : "#F4CFC9", background: paper, color: ink } as CSSProperties

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={vars}>
      {/* header, like the printed page: Juz on the right, Surah on the left */}
      <div onClick={() => setBars((b) => !b)} dir="rtl" className="flex shrink-0 items-center justify-between px-3 pb-1.5 pt-[calc(0.35rem+env(safe-area-inset-top))] font-arabic text-sm">
        <span className="rounded-md px-3 py-0.5" style={{ border: `1px solid ${RED}`, background: "var(--banner-bg)" }}>{first ? `الجزء ${toArabicIndic(first.juz_number)}` : "\u00a0"}</span>
        <span className="rounded-md px-3 py-0.5" style={{ border: `1px solid ${RED}`, background: "var(--banner-bg)" }}>{arabicSurah ? `سورة ${arabicSurah}` : "\u00a0"}</span>
      </div>

      <div ref={area} className={`relative min-h-0 flex-1 overscroll-contain ${zoom > 1 ? "overflow-auto" : "overflow-y-auto overflow-x-hidden"}`}
        style={{ touchAction: zoom > 1 ? "pan-x pan-y" : "pan-y" }}
        onClick={() => { if (sheet === "none") { setBars((b) => !b); setSel(null) } else setSheet("none") }}>
        {error && (
          <div role="alert" className="mx-auto mt-16 flex max-w-xs flex-col items-center gap-3 text-center text-sm">
            <p>{error}</p>
            <Button onClick={() => { cache.delete(page); setVerses(undefined); setError(null); void load(page).then(setVerses).catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed")) }}>Try again</Button>
          </div>
        )}
        {!verses && !error && (
          <div className="mx-auto mt-6 w-full max-w-md space-y-3 px-4" aria-label="Loading page" role="status">
            {Array.from({ length: 15 }, (_, i) => <div key={i} className="h-5 animate-pulse rounded bg-black/5 dark:bg-white/10" />)}
          </div>
        )}

        {verses && (
          <div className="mx-1.5 rounded-sm" style={{ width: zoom > 1 ? `${zoom * 100}%` : "calc(100% - 0.75rem)", padding: 6, backgroundImage: frameTile(dark), backgroundSize: "16px 16px" }}>
            <div style={{ background: paper, border: `1.5px solid ${RED}`, outline: `1px solid ${dark ? "#D4AF67" : "#8E1F1F"}`, outlineOffset: "-4px" }}>
              <div ref={pageEl} lang="ar" className="quran-text select-none px-1.5"
                style={{ height: pageH, lineHeight: 1.6, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`, alignContent: page <= 2 ? "center" : undefined }}>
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
                          <span key={k} className={`rounded-[3px] ${centered ? "" : "text-center"} ${wordCls(w.key)}`} style={centered ? undefined : { flex: "1 1 auto" }}
                            onClick={(e) => { e.stopPropagation(); setSel(w.key); setSheet("verse"); setBars(false) }}>
                            {w.end ? <AyahMarker variant="mushaf" n={w.verse} /> : w.text}
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                }) : (
                  <p className="row-span-full text-justify" dir="rtl">
                    {verses.map((v) => <span key={v.id} onClick={(e) => { e.stopPropagation(); setSel(v.verse_key); setSheet("verse") }} className={wordCls(v.verse_key)}>{v.text_uthmani}<AyahMarker variant="mushaf" n={v.verse_number} /> </span>)}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div onClick={() => setBars((b) => !b)} className="shrink-0 pb-[calc(0.4rem+env(safe-area-inset-bottom))] pt-1.5 text-center font-arabic text-sm" aria-label={`Page ${page}`}>
        <span className="rounded-full px-4 py-0.5" style={{ border: `1.5px solid ${RED}`, boxShadow: `0 0 0 2px ${paper}, 0 0 0 3.5px ${RED}` }}>{toArabicIndic(page)}</span>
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
            <p className="min-w-0 flex-1 truncate text-center text-sm font-medium">{title} · Page {page}</p>
            <button aria-label="Smaller text" onClick={() => setZoom((z) => Math.max(1, +(z - 0.15).toFixed(2)))} className="grid size-10 place-items-center rounded-full active:bg-white/10"><ZoomOut className="size-5" /></button>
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
                <button disabled={!firstRef} onClick={() => firstRef && void toggleBookmark({ surah: firstRef.surah, ayah: firstRef.ayah, page })} className="flex flex-col items-center gap-1 text-xs"><Bookmark className="size-5" />Bookmark</button>
              </div>
              <button aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} className="grid size-11 place-items-center rounded-full bg-white/10 active:bg-white/20 disabled:opacity-40"><ChevronRight className="size-6" /></button>
            </div>
          </div>
        </>
      )}

      {sheet !== "none" && (
        <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-card-foreground shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-medium">{sheet === "audio" ? "Listen from this page" : sheet === "goto" ? "Go to page" : `Ayah ${sel}`}</p>
            <button aria-label="Close" onClick={() => { setSheet("none"); setSel(null) }} className="grid size-9 place-items-center rounded-full bg-secondary"><X className="size-4" /></button>
          </div>
          {sheet === "audio" && firstRef && <AudioControls surah={firstRef.surah} from={firstRef.ayah} />}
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
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" onClick={() => void toggleBookmark({ surah: selRef.surah, ayah: selRef.ayah, page: selVerse?.page_number ?? page })}><Bookmark />Save</Button>
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" asChild><Link to={`/hifz/practice?surah=${selRef.surah}&from=${selRef.ayah}&to=${selRef.ayah}`}><Brain />Memorize</Link></Button>
              <Button variant="outline" className="h-auto flex-col gap-1 py-3" asChild><Link to={`/recite?surah=${selRef.surah}&from=${selRef.ayah}&to=${selRef.ayah}`}><Mic />Recite</Link></Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Surah banner like the printed Mushaf: order on the right, name in the middle, Ayah count on the left. */
function Banner({ ch, bism }: { ch?: Chapter; bism?: string }) {
  return (
    <div className="my-auto" dir="rtl">
      <div className="flex items-center justify-between rounded-lg px-2.5 py-0.5"
        style={{ background: "var(--banner-bg)", margin: "0 5px", fontSize: "0.82em", lineHeight: 1.55, boxShadow: `0 0 0 1.5px ${RED}, 0 0 0 3px var(--page-paper), 0 0 0 4.5px ${RED}` }}>
        <span style={{ fontSize: "0.62em" }}>{ch ? `ترتيبها ${toArabicIndic(ch.id)}` : ""}</span>
        <span className="font-semibold">{ch ? `سورة ${ch.name_arabic}` : ""}</span>
        <span style={{ fontSize: "0.62em" }}>{ch ? `آياتها ${toArabicIndic(ch.verses_count)}` : ""}</span>
      </div>
      {bism && <div className="text-center" style={{ fontSize: "0.85em" }}>{bism}</div>}
    </div>
  )
}
