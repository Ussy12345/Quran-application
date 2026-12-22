import { fetchPageRemote, getChapters } from "@/services/quran/api"
import { getDB } from "./db"
import { downloadSurahAudio, downloadSurahText } from "./downloads"

export interface AllProgress {
  phase: "text" | "pages" | "audio" | "done"
  done: number
  total: number
  bytes: number
  note?: string
}

export interface AllOptions {
  text: boolean
  pages: boolean
  audio?: { reciterId: number; reciterLabel: string }
  onProgress: (p: AllProgress) => void
  shouldStop: () => boolean
}

const sizeOf = (v: unknown) => new Blob([JSON.stringify(v)]).size
const stopError = () => new DOMException("Paused", "AbortError")

/**
 * One-time download of the whole Quran: text, all 604 Mushaf pages and, optionally, a reciter's audio.
 * Anything already downloaded is skipped, so after a pause or a dropped connection it carries on where it stopped.
 */
export async function downloadEverything(o: AllOptions): Promise<void> {
  void navigator.storage?.persist?.() // ask the browser not to clear this data when space runs low
  const db = await getDB()
  const chapters = await getChapters()
  let bytes = 0

  if (o.text) {
    let done = 0
    for (const c of chapters) {
      if (o.shouldStop()) throw stopError()
      if (!(await db.get("downloads", `text:${c.id}`))) bytes += (await downloadSurahText(c.id, c.name_simple)).bytes
      o.onProgress({ phase: "text", done: ++done, total: chapters.length, bytes })
    }
  }

  if (o.pages) {
    const BLOCK = 50
    let done = 0
    for (let a = 1; a <= 604; a += BLOCK) {
      const b = Math.min(604, a + BLOCK - 1)
      let blockBytes = 0
      for (let p = a; p <= b; p++) {
        if (o.shouldStop()) throw stopError()
        let v = await db.get("pageText", p)
        if (!v) { v = await fetchPageRemote(p); await db.put("pageText", v, p); bytes += sizeOf(v) }
        blockBytes += sizeOf(v)
        o.onProgress({ phase: "pages", done: ++done, total: 604, bytes })
      }
      await db.put("downloads", { id: `pages:${a}-${b}`, kind: "mushaf-pages", label: `Mushaf pages ${a}–${b}`, bytes: blockBytes, at: new Date().toISOString(), meta: { from: a, to: b } })
    }
  }

  if (o.audio) {
    const { reciterId, reciterLabel } = o.audio
    let doneSurahs = 0
    for (const c of chapters) {
      if (o.shouldStop()) throw stopError()
      if (!(await db.get("downloads", `audio:${reciterId}:${c.id}`))) {
        const rec = await downloadSurahAudio(reciterId, reciterLabel, c.id, c.name_simple,
          (p) => o.onProgress({ phase: "audio", done: doneSurahs + p, total: chapters.length, bytes, note: c.name_simple }), o.shouldStop)
        bytes += rec.bytes
      }
      o.onProgress({ phase: "audio", done: ++doneSurahs, total: chapters.length, bytes, note: c.name_simple })
    }
  }
  o.onProgress({ phase: "done", done: 1, total: 1, bytes })
}
