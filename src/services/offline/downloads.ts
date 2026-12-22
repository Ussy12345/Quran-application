import { getDB } from "./db"
import type { DownloadRecord } from "./db"
import { fetchChapterRemote, fetchPageRemote, getVerseAudio, persistAudioList } from "@/services/quran/api"

export const AUDIO_CACHE = "qh-audio-v1"

export async function listDownloads(): Promise<DownloadRecord[]> {
  const all = await (await getDB()).getAll("downloads")
  return all.sort((a, b) => b.at.localeCompare(a.at))
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null
  const e = await navigator.storage.estimate()
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 }
}

const sizeOf = (v: unknown) => new Blob([JSON.stringify(v)]).size

export async function downloadSurahText(
  chapter: number,
  label: string,
  onProgress?: (p: number) => void
): Promise<DownloadRecord> {
  const verses = await fetchChapterRemote(chapter)
  const db = await getDB()
  await db.put("chapterText", verses, chapter)
  const rec: DownloadRecord = {
    id: `text:${chapter}`, kind: "surah-text", label: `${label} (text)`,
    bytes: sizeOf(verses), at: new Date().toISOString(), meta: { chapter },
  }
  await db.put("downloads", rec)
  onProgress?.(1)
  return rec
}

export async function downloadPages(
  from: number,
  to: number,
  onProgress?: (p: number) => void
): Promise<DownloadRecord> {
  const db = await getDB()
  let bytes = 0
  for (let p = from; p <= to; p++) {
    const verses = await fetchPageRemote(p)
    await db.put("pageText", verses, p)
    bytes += sizeOf(verses)
    onProgress?.((p - from + 1) / (to - from + 1))
  }
  const rec: DownloadRecord = {
    id: `pages:${from}-${to}`, kind: "mushaf-pages", label: `Mushaf pages ${from}–${to}`,
    bytes, at: new Date().toISOString(), meta: { from, to },
  }
  await db.put("downloads", rec)
  return rec
}

export async function downloadSurahAudio(
  reciterId: number,
  reciterLabel: string,
  chapter: number,
  chapterLabel: string,
  onProgress?: (p: number) => void,
  shouldStop?: () => boolean
): Promise<DownloadRecord> {
  if (typeof caches === "undefined") throw new Error("Offline audio is not supported in this browser.")
  const files = await getVerseAudio(reciterId, chapter)
  await persistAudioList(reciterId, chapter, files)
  const cache = await caches.open(AUDIO_CACHE)
  let bytes = 0
  for (let i = 0; i < files.length; i++) {
    if (shouldStop?.()) throw new DOMException("Paused", "AbortError")
    let res: Response
    try { res = await fetch(files[i].url, { mode: "cors" }) } catch {
      throw new Error("This reciter's audio server does not allow offline copies. You can still listen online.")
    }
    if (!res.ok) throw new Error(`Audio download failed (${res.status}).`)
    const copy = res.clone()
    bytes += (await copy.blob()).size
    await cache.put(files[i].url, res)
    onProgress?.((i + 1) / files.length)
  }
  const db = await getDB()
  const rec: DownloadRecord = {
    id: `audio:${reciterId}:${chapter}`, kind: "surah-audio", label: `${chapterLabel} · ${reciterLabel}`,
    bytes, at: new Date().toISOString(), meta: { reciterId, chapter },
  }
  await db.put("downloads", rec)
  return rec
}

export async function removeDownload(rec: DownloadRecord): Promise<void> {
  const db = await getDB()
  if (rec.kind === "surah-text") await db.delete("chapterText", Number(rec.meta?.chapter))
  if (rec.kind === "mushaf-pages") {
    for (let p = Number(rec.meta?.from); p <= Number(rec.meta?.to); p++) await db.delete("pageText", p)
  }
  if (rec.kind === "surah-audio" && typeof caches !== "undefined") {
    const files = await getVerseAudio(Number(rec.meta?.reciterId), Number(rec.meta?.chapter)).catch(() => [])
    const cache = await caches.open(AUDIO_CACHE)
    for (const f of files) await cache.delete(f.url)
  }
  await db.delete("downloads", rec.id)
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}
