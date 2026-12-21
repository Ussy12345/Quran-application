import type { Chapter, Passage } from "@/types/quran"

export const TOTAL_SURAHS = 114
export const TOTAL_JUZ = 30
export const TOTAL_PAGES = 604
export const TOTAL_AYAHS = 6236

export function clampPage(n: number): number {
  if (!Number.isFinite(n)) return 1
  return Math.min(TOTAL_PAGES, Math.max(1, Math.trunc(n)))
}

export function parseVerseKey(key: string): { surah: number; ayah: number } | null {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(key)
  if (!m) return null
  return { surah: Number(m[1]), ayah: Number(m[2]) }
}

export function validatePassage(p: Passage, chapters: Chapter[]): string | null {
  const c = chapters.find((x) => x.id === p.surah)
  if (!c) return "Unknown Surah"
  if (p.from < 1 || p.to < p.from) return "Invalid Ayah range"
  if (p.to > c.verses_count) return `This Surah has ${c.verses_count} Ayahs`
  return null
}

export function toArabicIndic(n: number): string {
  return String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)])
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
}

export function dayKey(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : d
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`
}
