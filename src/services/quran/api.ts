import { env } from "@/lib/env"
import { getDB, kvGet, kvSet } from "@/services/offline/db"
import { reciterFolder } from "@/services/audio/reciters"
import { attachTajweed } from "@/utils/tajweed"
import type { Chapter, Juz, Reciter, TranslationInfo, Verse, VerseAudio } from "@/types/quran"

export class QuranApiError extends Error {}

export type Script = "madinah" | "indopak"

/** Adds Tajweed colours to the words. Throws if the provider sent no Tajweed data at all. */
export function applyTajweed(verses: Verse[], on: boolean): Verse[] {
  if (!on) return verses
  if (!verses.some((v) => v.text_uthmani_tajweed)) throw new QuranApiError("Tajweed colours are not available from the Quran content provider.")
  for (const v of verses) if (v.text_uthmani_tajweed && v.words) attachTajweed(v.words, v.text_uthmani_tajweed)
  return verses
}

/** For the Indo-Pak script, the provider's `text_indopak` replaces the text shown. Throws if the provider did not send it. */
export function applyScript(verses: Verse[], script: Script): Verse[] {
  if (script === "madinah") return verses
  const has = verses.some((v) => v.text_indopak) || verses.some((v) => v.words?.some((w) => w.text_indopak))
  if (!has) throw new QuranApiError("The Indo-Pak script is not available from the Quran content provider.")
  return verses.map((v) => ({
    ...v,
    text_uthmani: v.text_indopak ?? v.text_uthmani,
    words: v.words?.map((w) => ({ ...w, text_uthmani: w.text_indopak ?? w.text_uthmani })),
  }))
}

async function getJson<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
  const url = new URL(env.quranApiBase.replace(/\/$/, "") + path)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  let res: Response
  try {
    res = await fetch(url.toString())
  } catch {
    throw new QuranApiError("Could not reach the Quran content service. Check your connection.")
  }
  if (!res.ok) throw new QuranApiError(`Quran content service returned ${res.status}.`)
  return (await res.json()) as T
}

interface Paged {
  pagination?: { next_page: number | null }
}

async function getAllPages<T extends Paged, R>(
  path: string,
  params: Record<string, string | number | boolean>,
  pick: (r: T) => R[]
): Promise<R[]> {
  const out: R[] = []
  let page: number | null = 1
  let guard = 0
  while (page && guard++ < 40) {
    const r: T = await getJson<T>(path, { ...params, per_page: 50, page })
    out.push(...pick(r))
    page = r.pagination?.next_page ?? null
  }
  return out
}

export async function getChapters(): Promise<Chapter[]> {
  const cached = await kvGet<Chapter[]>("chapters")
  if (cached && cached.length === 114) return cached
  const r = await getJson<{ chapters: Chapter[] }>("/chapters", { language: "en" })
  if (r.chapters.length === 114) await kvSet("chapters", r.chapters)
  return r.chapters
}

export async function getJuzs(): Promise<Juz[]> {
  const cached = await kvGet<Juz[]>("juzs")
  if (cached && cached.length === 30) return cached
  const r = await getJson<{ juzs: Juz[] }>("/juzs")
  // The API can list a juz more than once; keep unique juz_number.
  const map = new Map<number, Juz>()
  r.juzs.forEach((j) => map.set(j.juz_number, j))
  const list = [...map.values()].sort((a, b) => a.juz_number - b.juz_number)
  if (list.length === 30) await kvSet("juzs", list)
  return list
}

export async function getJuzFirstPage(juz: number): Promise<number> {
  const r = await getJson<{ verses: Verse[] }>(`/verses/by_juz/${juz}`, { per_page: 1, fields: "text_uthmani" })
  const v = r.verses[0]
  if (!v) throw new QuranApiError("Juz not found.")
  return v.page_number
}

/** Verses of a chapter. Uses downloaded copy when present (offline-first). */
export async function getVersesByChapter(chapter: number, translationId?: number | null, script: Script = "madinah"): Promise<Verse[]> {
  if (!translationId && script === "madinah") {
    const local = await (await getDB()).get("chapterText", chapter)
    if (local) return local
  }
  const params: Record<string, string | number | boolean> = { fields: script === "indopak" ? "text_uthmani,text_indopak" : "text_uthmani" }
  if (translationId) params.translations = translationId
  const out = await getAllPages<{ verses: Verse[] } & Paged, Verse>(`/verses/by_chapter/${chapter}`, params, (r) => r.verses)
  return applyScript(out, script)
}

/** Verses of one Madinah Mushaf page, with word-level line numbers. */
export async function getVersesByPage(page: number, script: Script = "madinah", tajweed = false): Promise<Verse[]> {
  const db = await getDB()
  const tj = tajweed && script === "madinah"
  const key = tj ? 2000 + page : script === "indopak" ? 1000 + page : page // Indo-Pak copies are kept apart from the downloaded Madinah pages
  const local = await db.get("pageText", key)
  if (local) return local
  const fresh = applyTajweed(applyScript(await fetchPageRemote(page, script, tj), script), tj)
  void db.put("pageText", fresh, key).catch(() => undefined) // remember it: next time this page opens instantly, even offline
  return fresh
}

export async function fetchPageRemote(page: number, script: Script = "madinah", tajweed = false): Promise<Verse[]> {
  const ip = script === "indopak"
  return getAllPages<{ verses: Verse[] } & Paged, Verse>(
    `/verses/by_page/${page}`,
    { words: true, word_fields: ip ? "text_uthmani,text_indopak,line_number,page_number" : "text_uthmani,line_number,page_number", fields: ip ? "text_uthmani,text_indopak" : tajweed ? "text_uthmani,text_uthmani_tajweed" : "text_uthmani" },
    (r) => r.verses
  )
}

export async function fetchChapterRemote(chapter: number): Promise<Verse[]> {
  return getAllPages<{ verses: Verse[] } & Paged, Verse>(
    `/verses/by_chapter/${chapter}`,
    { fields: "text_uthmani" },
    (r) => r.verses
  )
}

export async function getVerseByKey(key: string): Promise<Verse> {
  const r = await getJson<{ verse: Verse }>(`/verses/by_key/${key}`, { fields: "text_uthmani" })
  return r.verse
}

/** Opening formula shown above Surahs that have bismillah_pre. Taken from verse 1:1 of the source, never hardcoded. */
export async function getBismillahText(): Promise<string> {
  const cached = await kvGet<string>("bismillah")
  if (cached) return cached
  const v = await getVerseByKey("1:1")
  await kvSet("bismillah", v.text_uthmani)
  return v.text_uthmani
}

export async function getTranslations(): Promise<TranslationInfo[]> {
  const cached = await kvGet<TranslationInfo[]>("translations")
  if (cached) return cached
  const r = await getJson<{ translations: TranslationInfo[] }>("/resources/translations", { language: "en" })
  const list = r.translations.filter((t) => t.language_name?.toLowerCase() === "english")
  await kvSet("translations", list)
  return list
}

export async function getRecitations(): Promise<Reciter[]> {
  const cached = await kvGet<Reciter[]>("recitations-list")
  if (cached) return cached
  const r = await getJson<{ recitations: { id: number; reciter_name: string; style?: string | null }[] }>(
    "/resources/recitations"
  )
  const list = r.recitations.map((x) => ({ id: x.id, name: x.reciter_name, style: x.style ?? undefined }))
  await kvSet("recitations-list", list)
  return list
}

export function absoluteAudioUrl(u: string): string {
  if (/^https?:\/\//.test(u)) return u
  if (u.startsWith("//")) return "https:" + u
  return env.quranAudioBase.replace(/\/$/, "") + "/" + u.replace(/^\//, "")
}

const audioListCache = new Map<string, VerseAudio[]>()

export async function getVerseAudio(reciterId: number, chapter: number): Promise<VerseAudio[]> {
  const key = `${reciterId}:${chapter}`
  const hit = audioListCache.get(key)
  if (hit) return hit
  const folder = reciterFolder(reciterId)
  if (folder) {
    // Ayah-by-Ayah files: <base>/<folder>/<SSS><AAA>.mp3
    const ch = (await getChapters()).find((c) => c.id === chapter)
    if (!ch) throw new QuranApiError("Unknown Surah.")
    const pad = (n: number) => String(n).padStart(3, "0")
    const list = Array.from({ length: ch.verses_count }, (_, i) => ({
      verse_key: `${chapter}:${i + 1}`,
      url: `${env.everyAyahBase.replace(/\/$/, "")}/${folder}/${pad(chapter)}${pad(i + 1)}.mp3`,
    }))
    audioListCache.set(key, list)
    return list
  }
  const saved = await kvGet<VerseAudio[]>("audiolist:" + key)
  if (saved) {
    audioListCache.set(key, saved)
    return saved
  }
  const files = await getAllPages<{ audio_files: { verse_key: string; url: string }[] } & Paged, VerseAudio>(
    `/recitations/${reciterId}/by_chapter/${chapter}`,
    {},
    (r) => r.audio_files.map((f) => ({ verse_key: f.verse_key, url: absoluteAudioUrl(f.url) }))
  )
  audioListCache.set(key, files)
  return files
}

export async function persistAudioList(reciterId: number, chapter: number, list: VerseAudio[]) {
  await kvSet(`audiolist:${reciterId}:${chapter}`, list)
}
