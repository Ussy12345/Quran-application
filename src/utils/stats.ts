import type { ActivityEvent, MemorizationItem } from "@/types/db"
import { dayKey } from "./quran"
import { ayahCount, stateOf } from "./revision"

export interface Stats {
  pagesRead: number
  ayahsMemorized: number
  surahsMemorized: number
  readingSessions: number
  revisionSessions: number
  recitationSessions: number
  revisionDue: number
  streak: number
  week: { day: string; label: string; count: number }[]
  pagesReadToday: number
  ayahsMemorizedToday: number
}

export function computeStats(
  activity: ActivityEvent[],
  items: MemorizationItem[],
  verseCounts: Record<number, number>,
  now: Date = new Date()
): Stats {
  const reads = activity.filter((a) => a.type === "read")
  const today = dayKey(now)
  const confirmed = items.filter((i) => i.confirmed_at)

  // A Surah counts as memorized only when its confirmed ranges cover every Ayah.
  const covered = new Map<number, Set<number>>()
  confirmed.forEach((i) => {
    const s = covered.get(i.surah) ?? new Set<number>()
    for (let a = i.from_ayah; a <= i.to_ayah; a++) s.add(a)
    covered.set(i.surah, s)
  })
  let surahs = 0
  covered.forEach((s, id) => { if (verseCounts[id] && s.size >= verseCounts[id]) surahs++ })

  const days = new Set(activity.map((a) => dayKey(a.at)))
  let streak = 0
  const cursor = new Date(now)
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (days.has(dayKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1) }

  const week = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (6 - k))
    const key = dayKey(d)
    return { day: key, label: d.toLocaleDateString(undefined, { weekday: "short" }), count: activity.filter((a) => dayKey(a.at) === key).length }
  })

  return {
    pagesRead: new Set(reads.map((r) => r.page)).size,
    ayahsMemorized: confirmed.reduce((s, i) => s + ayahCount(i), 0),
    surahsMemorized: surahs,
    readingSessions: reads.length,
    revisionSessions: activity.filter((a) => a.type === "revision").length,
    recitationSessions: activity.filter((a) => a.type === "recitation").length,
    revisionDue: confirmed.filter((i) => ["due", "needs_practice"].includes(stateOf(i, now))).length,
    streak,
    week,
    pagesReadToday: new Set(reads.filter((r) => dayKey(r.at) === today).map((r) => r.page)).size,
    ayahsMemorizedToday: confirmed.filter((i) => i.confirmed_at && dayKey(i.confirmed_at) === today).reduce((s, i) => s + ayahCount(i), 0),
  }
}
