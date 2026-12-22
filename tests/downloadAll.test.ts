import "fake-indexeddb/auto"
import { describe, expect, it, vi } from "vitest"

vi.mock("../src/services/quran/api", () => ({
  getChapters: async () => [{ id: 1, name_simple: "One" }, { id: 2, name_simple: "Two" }, { id: 3, name_simple: "Three" }],
  fetchChapterRemote: async (n: number) => [{ id: n, verse_key: `${n}:1`, verse_number: 1, text_uthmani: "x" }],
  fetchPageRemote: async (p: number) => [{ id: p, verse_key: "1:1", verse_number: 1, text_uthmani: "x" }],
  getVerseAudio: async () => [],
  persistAudioList: async () => undefined,
}))

import { downloadEverything } from "../src/services/offline/downloadAll"
import { getDB } from "../src/services/offline/db"
import { estimateAudioMB, reciterKbps } from "../src/services/audio/reciters"

describe("download everything", () => {
  it("can be paused and then carries on without repeating finished work", async () => {
    let calls = 0
    const seen: string[] = []
    await expect(downloadEverything({
      text: true, pages: false, onProgress: (p) => seen.push(`${p.phase}:${p.done}`),
      shouldStop: () => ++calls > 2,
    })).rejects.toMatchObject({ name: "AbortError" })
    const db = await getDB()
    expect((await db.getAll("downloads")).filter((d) => d.kind === "surah-text").length).toBe(2)

    seen.length = 0
    await downloadEverything({ text: true, pages: false, onProgress: (p) => seen.push(`${p.phase}:${p.done}`), shouldStop: () => false })
    expect((await db.getAll("downloads")).filter((d) => d.kind === "surah-text").length).toBe(3)
    expect(seen[seen.length - 1]).toBe("done:1")
  })

  it("saves all 604 pages in blocks", async () => {
    await downloadEverything({ text: false, pages: true, onProgress: () => undefined, shouldStop: () => false })
    const db = await getDB()
    expect((await db.getAllKeys("pageText")).length).toBe(604)
    expect((await db.getAll("downloads")).filter((d) => d.kind === "mushaf-pages").length).toBe(13)
  })
})

describe("audio size estimate", () => {
  it("scales with the reciter's bit rate", () => {
    expect(reciterKbps(1001)).toBe(128)
    expect(estimateAudioMB(1001)).toBeGreaterThan(300)
    expect(estimateAudioMB(1004)).toBeLessThan(estimateAudioMB(1001)) // Maher Al-Muaiqly is 64 kbps
  })
})
