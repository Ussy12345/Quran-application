import type { Verse } from "@/types/quran"
import { parseVerseKey } from "@/utils/quran"
import type { Seg } from "@/types/quran"
import { isMarkOnly } from "@/utils/arabic"

export interface MWord { key: string; verse: number; end: boolean; text: string; tj?: Seg[] }
export interface MLine { no: number; words: MWord[]; header?: number }

export type Row =
  | { kind: "empty" }
  | { kind: "line"; line: MLine; bannerAbove?: number }
  | { kind: "banner"; surah: number; withBism?: boolean }
  | { kind: "bism" }

/** Groups a page's words by the Madinah Mushaf line number supplied by the provider. Null if line data is missing. */
export function buildLines(verses: Verse[]): Map<number, MLine> | null {
  const map = new Map<number, MLine>()
  for (const v of verses) {
    const ref = parseVerseKey(v.verse_key)
    if (!v.words?.length || !ref) return null
    let first = true
    for (const w of v.words) {
      if (w.line_number == null) return null
      const line = map.get(w.line_number) ?? { no: w.line_number, words: [] }
      if (first && v.verse_number === 1) line.header = ref.surah
      first = false
      const end = w.char_type_name === "end"
      let text = (w.text_uthmani ?? "").replace(/\u25cc/g, "")
      const prev = line.words[line.words.length - 1]
      if (!end && isMarkOnly(text)) {
        // A pause sign or small letter on its own has no letter to sit on, and fonts then draw a dotted circle (the "white dots").
        if (prev && !prev.end) { prev.text += "\u00a0" + text.trim(); map.set(w.line_number, line); continue }
        text = "\u00a0" + text.trim()
      }
      line.words.push({ key: v.verse_key, verse: v.verse_number, end, text, tj: w.tj })
      map.set(w.line_number, line)
    }
  }
  return map
}

/** Lays the page out as fixed rows. Surah banner and bismillah take the empty rows before a Surah's first line. */
export function buildRows(lines: Map<number, MLine>, page: number, hasBism: (surah: number) => boolean): Row[] {
  const maxLine = Math.max(...lines.keys())
  const total = page <= 2 ? maxLine : Math.max(15, maxLine)
  const rows: Row[] = Array.from({ length: total }, () => ({ kind: "empty" }) as Row)
  lines.forEach((l, no) => { if (no >= 1 && no <= total) rows[no - 1] = { kind: "line", line: l } })

  lines.forEach((l, no) => {
    if (!l.header) return
    const k = no - 1
    let start = k
    while (start - 1 >= 0 && rows[start - 1].kind === "empty") start--
    const run = k - start
    const bism = hasBism(l.header)
    if (run >= 2 && bism) {
      rows[start] = { kind: "banner", surah: l.header }
      rows[start + 1] = { kind: "bism" }
    } else if (run >= 1) {
      rows[start] = { kind: "banner", surah: l.header, withBism: bism }
    } else {
      rows[k] = { kind: "line", line: l, bannerAbove: l.header } // no free row: show the banner inside this row
    }
  })
  return rows
}
