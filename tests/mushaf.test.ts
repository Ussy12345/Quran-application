import { describe, expect, it } from "vitest"
import { buildLines, buildRows } from "../src/utils/mushaf"
import type { Verse } from "../src/types/quran"

// Placeholder words only. Never Quranic text.
const w = (position: number, line: number, end = false) => ({ position, char_type_name: end ? "end" : "word", text_uthmani: "كلمة", line_number: line, page_number: 3 })
const verse = (n: number, words: ReturnType<typeof w>[], key = `5:${n}`): Verse => ({ id: n, verse_key: key, verse_number: n, page_number: 3, juz_number: 1, text_uthmani: "كلمة", words })

describe("mushaf layout", () => {
  it("groups words by line and returns null without line data", () => {
    const ok = buildLines([verse(2, [w(1, 4), w(2, 4), w(3, 5, true)])])!
    expect([...ok.keys()]).toEqual([4, 5])
    expect(ok.get(4)!.words).toHaveLength(2)
    const bad = buildLines([{ ...verse(2, []), words: [{ position: 1, char_type_name: "word" }] }])
    expect(bad).toBeNull()
  })
  it("always gives a 15-row page and puts banner + bismillah in the free rows before a Surah", () => {
    const lines = buildLines([verse(1, [w(1, 3), w(2, 3), w(3, 4, true)], "7:1")])!
    const rows = buildRows(lines, 5, () => true)
    expect(rows).toHaveLength(15)
    expect(rows[0].kind).toBe("banner")
    expect(rows[1].kind).toBe("bism")
    expect(rows[2].kind).toBe("line")
  })
  it("uses one banner row (with bismillah inside) when only one free row exists, and none for Surahs without bismillah", () => {
    const lines = buildLines([verse(1, [w(1, 2), w(2, 2, true)], "9:1")])!
    expect(buildRows(lines, 5, () => false)[0]).toEqual({ kind: "banner", surah: 9, withBism: false })
    expect(buildRows(lines, 5, () => true)[0]).toEqual({ kind: "banner", surah: 9, withBism: true })
  })
  it("never drops a Surah header when no row is free", () => {
    const lines = buildLines([verse(1, [w(1, 1), w(2, 1, true)], "2:1")])!
    const rows = buildRows(lines, 5, () => true)
    expect(rows[0].kind === "line" && rows[0].bannerAbove).toBe(2)
  })
  it("pages 1 and 2 keep their own short row count", () => {
    const lines = buildLines([verse(2, [w(1, 2), w(2, 8, true)])])!
    expect(buildRows(lines, 1, () => false)).toHaveLength(8)
  })
})
