import { getDB, kvGet, kvSet } from "./db"
import { uid, nowIso } from "@/utils/id"
import { applyRating } from "@/utils/revision"
import type {
  ActivityEvent,
  Bookmark,
  Goals,
  MemorizationItem,
  Prefs,
  ReadingPosition,
  RevisionEntry,
  StoredRecitation,
} from "@/types/db"

type Listener = () => void
const listeners = new Set<Listener>()
export function subscribeData(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
let syncHook: (() => void) | null = null
export function setSyncHook(fn: (() => void) | null) {
  syncHook = fn
}
function changed() {
  listeners.forEach((l) => l())
  syncHook?.()
}

export const DEFAULT_PREFS: Prefs = {
  theme: "light",
  lang: "en",
  reciter_name: "Mishary Rashid Alafasy",
  arabic_font_scale: 1,
  translation_id: null,
  show_translation: false,
}
export const DEFAULT_GOALS: Goals = { daily_pages: 1, daily_hifz_ayahs: 5 }

// ---- preferences & goals -------------------------------------------------
export async function getPrefs(): Promise<Prefs> {
  return { ...DEFAULT_PREFS, ...((await kvGet<Prefs>("prefs")) ?? {}) }
}
export async function setPrefs(p: Partial<Prefs>) {
  await kvSet("prefs", { ...(await getPrefs()), ...p })
  changed()
}
export async function getGoals(): Promise<Goals> {
  return { ...DEFAULT_GOALS, ...((await kvGet<Goals>("goals")) ?? {}) }
}
export async function setGoals(g: Partial<Goals>) {
  await kvSet("goals", { ...(await getGoals()), ...g, updated_at: nowIso() })
  changed()
}

// ---- reading position ------------------------------------------------------
export async function getPosition(): Promise<ReadingPosition | undefined> {
  return kvGet<ReadingPosition>("position")
}
export async function setPosition(p: Omit<ReadingPosition, "updated_at">) {
  await kvSet("position", { ...p, updated_at: nowIso() })
  changed()
}

// ---- bookmarks -------------------------------------------------------------
export async function listBookmarks(): Promise<Bookmark[]> {
  const all = await (await getDB()).getAll("bookmarks")
  return all.sort((a, b) => b.created_at.localeCompare(a.created_at))
}
export async function toggleBookmark(b: { surah: number; ayah: number; page: number | null }): Promise<boolean> {
  const db = await getDB()
  const all = await db.getAll("bookmarks")
  const existing = all.find((x) => x.surah === b.surah && x.ayah === b.ayah)
  if (existing) {
    await db.delete("bookmarks", existing.id)
    await addTombstone("user_bookmarks", existing.id)
    changed()
    return false
  }
  await db.put("bookmarks", { id: uid(), ...b, note: null, created_at: nowIso() })
  changed()
  return true
}
export async function removeBookmark(id: string) {
  await (await getDB()).delete("bookmarks", id)
  await addTombstone("user_bookmarks", id)
  changed()
}

// ---- memorization ----------------------------------------------------------
export async function listItems(): Promise<MemorizationItem[]> {
  const all = await (await getDB()).getAll("items")
  return all.sort((a, b) => a.surah - b.surah || a.from_ayah - b.from_ayah)
}
export async function getItem(id: string) {
  return (await getDB()).get("items", id)
}

/** Creates a passage in "learning" state. It is NOT marked memorized until the user confirms. */
export async function startItem(surah: number, from: number, to: number): Promise<MemorizationItem> {
  const db = await getDB()
  const all = await db.getAll("items")
  const found = all.find((i) => i.surah === surah && i.from_ayah === from && i.to_ayah === to)
  if (found) return found
  const t = nowIso()
  const item: MemorizationItem = {
    id: uid(), surah, from_ayah: from, to_ayah: to, status: "learning",
    confirmed_at: null, created_at: t, updated_at: t,
    ease: 2.3, interval_days: 0, repetitions: 0, lapses: 0, due_at: null, last_reviewed_at: null,
  }
  await db.put("items", item)
  changed()
  return item
}

/** The user explicitly confirms memorization; first revision is scheduled for tomorrow. */
export async function confirmMemorized(id: string): Promise<MemorizationItem | undefined> {
  const db = await getDB()
  const item = await db.get("items", id)
  if (!item) return
  const t = new Date()
  const next: MemorizationItem = {
    ...item, status: "memorized", confirmed_at: t.toISOString(), updated_at: t.toISOString(),
    interval_days: 1, due_at: new Date(t.getTime() + 86_400_000).toISOString(),
  }
  await db.put("items", next)
  await addActivity({ type: "hifz", surah: item.surah })
  changed()
  return next
}

export async function markNeedsPractice(id: string) {
  const db = await getDB()
  const item = await db.get("items", id)
  if (!item) return
  await db.put("items", { ...item, status: "needs_practice", due_at: nowIso(), updated_at: nowIso() })
  changed()
}

export async function removeItem(id: string) {
  const db = await getDB()
  await db.delete("items", id)
  const revs = await db.getAllFromIndex("revisions", "by_item", id)
  for (const r of revs) {
    await db.delete("revisions", r.id)
    await addTombstone("revision_history", r.id)
  }
  await addTombstone("memorization_items", id)
  changed()
}

export async function recordRevision(
  id: string,
  rating: 0 | 1 | 2 | 3,
  source: RevisionEntry["source"],
  aiScore: number | null = null
) {
  const db = await getDB()
  const item = await db.get("items", id)
  if (!item || !item.confirmed_at) return
  await db.put("items", applyRating(item, rating))
  await db.put("revisions", { id: uid(), item_id: id, reviewed_at: nowIso(), rating, source, ai_score: aiScore })
  await addActivity({ type: "revision", surah: item.surah })
  changed()
}
export async function listRevisions(itemId?: string): Promise<RevisionEntry[]> {
  const db = await getDB()
  const all = itemId ? await db.getAllFromIndex("revisions", "by_item", itemId) : await db.getAll("revisions")
  return all.sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at))
}

// ---- activity --------------------------------------------------------------
export async function addActivity(e: Omit<ActivityEvent, "id" | "at">) {
  await (await getDB()).put("activity", { id: uid(), at: nowIso(), ...e })
  changed()
}
export async function listActivity(): Promise<ActivityEvent[]> {
  const all = await (await getDB()).getAll("activity")
  return all.sort((a, b) => b.at.localeCompare(a.at))
}

// ---- recitation history ----------------------------------------------------
export async function saveRecitation(r: StoredRecitation) {
  await (await getDB()).put("recitations", r)
  await addActivity({ type: "recitation", surah: r.surah })
  changed()
}
export async function listRecitations(): Promise<StoredRecitation[]> {
  const all = await (await getDB()).getAll("recitations")
  return all.sort((a, b) => b.at.localeCompare(a.at))
}
export async function getRecitation(id: string) {
  return (await getDB()).get("recitations", id)
}

// ---- tombstones (deletes waiting to reach the server) ----------------------
export interface Tombstone { table: string; id: string }
export async function addTombstone(table: string, id: string) {
  const t = (await kvGet<Tombstone[]>("tombstones")) ?? []
  t.push({ table, id })
  await kvSet("tombstones", t)
}
export async function takeTombstones(): Promise<Tombstone[]> {
  const t = (await kvGet<Tombstone[]>("tombstones")) ?? []
  return t
}
export async function clearTombstones() {
  await kvSet("tombstones", [])
}

/** Remove personal learning data from this device (keeps downloaded Quran content). */
export async function clearPersonalData() {
  const db = await getDB()
  for (const n of ["bookmarks", "items", "revisions", "activity", "recitations"] as const) await db.clear(n)
  for (const k of ["prefs", "goals", "position", "tombstones", "sync-status"]) await db.delete("kv", k)
  changed()
}
