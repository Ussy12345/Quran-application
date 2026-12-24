import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import AyahMarker from "@/components/quran/AyahMarker"
import TajWord from "@/components/quran/TajWord"
import { hasSigns, stripSigns } from "@/utils/signs"
import { useSigns } from "@/hooks/useSigns"
import type { MWord, Row } from "@/utils/mushaf"
import { toArabicIndic } from "@/utils/quran"
import type { Chapter } from "@/types/quran"

export interface MushafPageProps {
  rows: Row[]
  page: number
  byId: Map<number, Chapter>
  bism?: string
  zoom?: number
  script?: "madinah" | "indopak"
  wordClass: (rowIdx: number, wordIdx: number, w: MWord) => string
  onWord?: (rowIdx: number, wordIdx: number, w: MWord) => void
  showTajweed?: (rowIdx: number, wordIdx: number, w: MWord) => boolean
}

/** One Madinah-style page: justified lines that fill the screen width. Reused by the live recitation screen. */
export default function MushafPage({ rows, page, byId, bism, zoom = 1, script = "madinah", wordClass, onWord, showTajweed }: MushafPageProps) {
  const { hideSigns } = useSigns()
  const area = useRef<HTMLDivElement>(null)
  const pageEl = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [fitPx, setFitPx] = useState(18)
  const fitCache = useRef(new Map<string, number>())
  const fontsOk = useRef(false)

  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const fit = useCallback(() => {
    const el = pageEl.current
    if (!el || size.w === 0) return
    const key = `${script}|${page}|${Math.round(size.w)}`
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
  }, [size.w, zoom, page, script])
  useLayoutEffect(() => { fit() }, [fit, rows])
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

  const rowCount = rows.length
  const naturalH = rowCount * fitPx * zoom * (script === "indopak" ? 3 : 2.1)
  const availH = Math.max(0, size.h - 8)
  const pageH = page <= 2 ? Math.min(availH, naturalH * 1.4) : Math.max(availH, naturalH)

  return (
    <div ref={area} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain" style={{ touchAction: "pan-y" }}>
      <div ref={pageEl} lang="ar" className={`quran-text select-none px-2 ${script === "indopak" ? "script-indopak" : ""}`}
        style={{ height: pageH, lineHeight: script === "indopak" ? 2.1 : 1.6, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`, alignContent: page <= 2 ? "center" : undefined }}>
        {rows.map((r, i) => {
          if (r.kind === "empty") return <div key={i} />
          if (r.kind === "banner") return <Banner key={i} ch={byId.get(r.surah)} bism={r.withBism ? bism : undefined} />
          if (r.kind === "bism") return <div key={i} className="flex items-center justify-center" style={{ fontSize: "0.95em" }}>{bism}</div>
          const centered = r.line.words.length <= 3
          return (
            <div key={i} className="flex flex-col justify-center">
              {r.bannerAbove && <Banner ch={byId.get(r.bannerAbove)} />}
              <div className={`mushaf-line items-center ${centered ? "centered" : ""}`}>
                {r.line.words.map((w, k) => (
                  <span key={k} className={`rounded-[3px] ${centered ? "" : "text-center"} ${wordClass(i, k, w)} ${!hideSigns && hasSigns(w.text) ? "qh-alt" : ""}`} style={centered ? undefined : { flex: "1 1 auto" }}
                    onClick={(e) => { if (onWord) { e.stopPropagation(); onWord(i, k, w) } }}>
                    {w.end ? <AyahMarker n={w.verse} /> : hideSigns ? stripSigns(w.text) : <TajWord text={w.text} tj={w.tj} on={!!showTajweed?.(i, k, w)} />}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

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
