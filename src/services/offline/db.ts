import { openDB, type DBSchema, type IDBPDatabase } from "idb"
import type {
  ActivityEvent,
  Bookmark,
  MemorizationItem,
  RevisionEntry,
  StoredRecitation,
} from "@/types/db"
import type { Verse } from "@/types/quran"

export interface DownloadRecord {
  id: string // e.g. "text:2", "pages:1-20", "audio:7:2"
  kind: "surah-text" | "mushaf-pages" | "surah-audio"
  label: string
  bytes: number
  at: string
  meta?: Record<string, number | string>
}

interface QHDB extends DBSchema {
  kv: { key: string; value: unknown }
  chapterText: { key: number; value: Verse[] }
  pageText: { key: number; value: Verse[] }
  bookmarks: { key: string; value: Bookmark }
  items: { key: string; value: MemorizationItem }
  revisions: { key: string; value: RevisionEntry; indexes: { by_item: string } }
  activity: { key: string; value: ActivityEvent }
  recitations: { key: string; value: StoredRecitation }
  downloads: { key: string; value: DownloadRecord }
}

let dbPromise: Promise<IDBPDatabase<QHDB>> | null = null

export function getDB(): Promise<IDBPDatabase<QHDB>> {
  if (!dbPromise) {
    dbPromise = openDB<QHDB>("quran-hifz-ai", 1, {
      upgrade(db) {
        db.createObjectStore("kv")
        db.createObjectStore("chapterText")
        db.createObjectStore("pageText")
        db.createObjectStore("bookmarks", { keyPath: "id" })
        db.createObjectStore("items", { keyPath: "id" })
        const rev = db.createObjectStore("revisions", { keyPath: "id" })
        rev.createIndex("by_item", "item_id")
        db.createObjectStore("activity", { keyPath: "id" })
        db.createObjectStore("recitations", { keyPath: "id" })
        db.createObjectStore("downloads", { keyPath: "id" })
      },
    })
  }
  return dbPromise
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await getDB()).get("kv", key)) as T | undefined
}
export async function kvSet(key: string, value: unknown): Promise<void> {
  await (await getDB()).put("kv", value, key)
}

/** Wipe every local store (used by sign out + delete account). */
export async function clearAllLocal(): Promise<void> {
  const db = await getDB()
  const names = [
    "kv", "chapterText", "pageText", "bookmarks", "items", "revisions", "activity", "recitations", "downloads",
  ] as const
  for (const n of names) await db.clear(n)
}
