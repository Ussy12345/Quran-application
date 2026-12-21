import { supabase } from "@/lib/supabase"
import { getDB, kvGet, kvSet } from "@/services/offline/db"
import {
  clearTombstones, getGoals, getPrefs, getPosition, takeTombstones, DEFAULT_PREFS,
} from "@/services/offline/repo"
import type { Bookmark, MemorizationItem, RevisionEntry } from "@/types/db"

let userId: string | null = null
let running = false
let queued = false
let timer: ReturnType<typeof setTimeout> | null = null

export function setSyncUser(id: string | null) {
  userId = id
}

export function scheduleSync() {
  if (!userId || !supabase) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void syncAll(), 1500)
}

export type SyncStatus = { at: string | null; error: string | null }
export async function getSyncStatus(): Promise<SyncStatus> {
  return (await kvGet<SyncStatus>("sync-status")) ?? { at: null, error: null }
}

/** Local-first sync: push local rows, apply tombstones, then pull anything newer from the server. */
export async function syncAll(): Promise<SyncStatus> {
  if (!userId || !supabase) return { at: null, error: "Not signed in" }
  if (running) {
    queued = true
    return getSyncStatus()
  }
  running = true
  const uid = userId
  let error: string | null = null
  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("Offline")
    const db = await getDB()
    const sb = supabase

    // 1. deletes
    const tombs = await takeTombstones()
    for (const t of tombs) {
      const r = await sb.from(t.table).delete().eq("id", t.id).eq("user_id", uid)
      if (r.error) throw r.error
    }
    await clearTombstones()

    // 2. push
    const bookmarks = await db.getAll("bookmarks")
    if (bookmarks.length) {
      const r = await sb.from("user_bookmarks").upsert(
        bookmarks.map((b) => ({ id: b.id, user_id: uid, surah: b.surah, ayah: b.ayah, page: b.page, note: b.note, created_at: b.created_at })),
        { onConflict: "id" }
      )
      if (r.error) throw r.error
    }
    const items = await db.getAll("items")
    if (items.length) {
      const r1 = await sb.from("memorization_items").upsert(
        items.map((i) => ({
          id: i.id, user_id: uid, surah: i.surah, from_ayah: i.from_ayah, to_ayah: i.to_ayah,
          status: i.status, confirmed_at: i.confirmed_at, created_at: i.created_at, updated_at: i.updated_at,
        })),
        { onConflict: "id" }
      )
      if (r1.error) throw r1.error
      const r2 = await sb.from("revision_schedule").upsert(
        items.map((i) => ({
          item_id: i.id, user_id: uid, ease: i.ease, interval_days: i.interval_days, repetitions: i.repetitions,
          lapses: i.lapses, due_at: i.due_at, last_reviewed_at: i.last_reviewed_at, updated_at: i.updated_at,
        })),
        { onConflict: "item_id" }
      )
      if (r2.error) throw r2.error
    }
    const revs = await db.getAll("revisions")
    if (revs.length) {
      const r = await sb.from("revision_history").upsert(
        revs.map((x) => ({ id: x.id, item_id: x.item_id, user_id: uid, reviewed_at: x.reviewed_at, rating: x.rating, source: x.source, ai_score: x.ai_score })),
        { onConflict: "id" }
      )
      if (r.error) throw r.error
    }
    const pos = await getPosition()
    if (pos) {
      const r = await sb.from("reading_progress").upsert(
        { user_id: uid, surah: pos.surah, ayah: pos.ayah, page: pos.page, mode: pos.mode, updated_at: pos.updated_at },
        { onConflict: "user_id" }
      )
      if (r.error) throw r.error
    }
    const goals = await getGoals()
    {
      const r = await sb.from("learning_goals").upsert(
        { user_id: uid, daily_pages: goals.daily_pages, daily_hifz_ayahs: goals.daily_hifz_ayahs },
        { onConflict: "user_id" }
      )
      if (r.error) throw r.error
    }
    const prefs = await getPrefs()
    {
      const r = await sb.from("user_preferences").upsert(
        { user_id: uid, ...prefs, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      )
      if (r.error) throw r.error
    }

    // 3. pull
    const rb = await sb.from("user_bookmarks").select("*")
    if (rb.error) throw rb.error
    for (const b of (rb.data ?? []) as (Bookmark & { user_id: string })[]) {
      if (!(await db.get("bookmarks", b.id)))
        await db.put("bookmarks", { id: b.id, surah: b.surah, ayah: b.ayah, page: b.page, note: b.note, created_at: b.created_at })
    }
    const ri = await sb.from("memorization_items").select("*, revision_schedule(*)")
    if (ri.error) throw ri.error
    type Remote = Omit<MemorizationItem, "ease" | "interval_days" | "repetitions" | "lapses" | "due_at" | "last_reviewed_at"> & {
      revision_schedule: Pick<MemorizationItem, "ease" | "interval_days" | "repetitions" | "lapses" | "due_at" | "last_reviewed_at"> | Pick<MemorizationItem, "ease" | "interval_days" | "repetitions" | "lapses" | "due_at" | "last_reviewed_at">[] | null
    }
    for (const r of (ri.data ?? []) as Remote[]) {
      const sched = Array.isArray(r.revision_schedule) ? r.revision_schedule[0] : r.revision_schedule
      const local = await db.get("items", r.id)
      if (local && local.updated_at >= r.updated_at) continue
      await db.put("items", {
        id: r.id, surah: r.surah, from_ayah: r.from_ayah, to_ayah: r.to_ayah, status: r.status,
        confirmed_at: r.confirmed_at, created_at: r.created_at, updated_at: r.updated_at,
        ease: sched?.ease ?? 2.3, interval_days: sched?.interval_days ?? 0, repetitions: sched?.repetitions ?? 0,
        lapses: sched?.lapses ?? 0, due_at: sched?.due_at ?? null, last_reviewed_at: sched?.last_reviewed_at ?? null,
      })
    }
    const rr = await sb.from("revision_history").select("*")
    if (rr.error) throw rr.error
    for (const x of (rr.data ?? []) as RevisionEntry[]) {
      if (!(await db.get("revisions", x.id)))
        await db.put("revisions", { id: x.id, item_id: x.item_id, reviewed_at: x.reviewed_at, rating: x.rating, source: x.source, ai_score: x.ai_score })
    }
    const rp = await sb.from("reading_progress").select("*").maybeSingle()
    if (!rp.error && rp.data) {
      const local = await getPosition()
      if (!local || local.updated_at < rp.data.updated_at)
        await kvSet("position", { surah: rp.data.surah, ayah: rp.data.ayah, page: rp.data.page, mode: rp.data.mode, updated_at: rp.data.updated_at })
    }
    const rpref = await sb.from("user_preferences").select("*").maybeSingle()
    if (!rpref.error && rpref.data) {
      const { user_id: _u, updated_at: _t, ...rest } = rpref.data as Record<string, unknown>
      void _u; void _t
      await kvSet("prefs", { ...DEFAULT_PREFS, ...rest })
    }
  } catch (e) {
    error = e instanceof Error ? e.message : (e as { message?: string })?.message ?? "Sync failed"
  } finally {
    running = false
  }
  const status: SyncStatus = { at: error ? (await getSyncStatus()).at : new Date().toISOString(), error }
  await kvSet("sync-status", status)
  if (queued) {
    queued = false
    scheduleSync()
  }
  return status
}
