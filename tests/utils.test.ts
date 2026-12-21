import { describe, expect, it } from "vitest"
import { applyRating, stateOf } from "../src/utils/revision"
import { computeStats } from "../src/utils/stats"
import { clampPage, parseVerseKey, validatePassage, toArabicIndic, formatDuration } from "../src/utils/quran"
import type { ActivityEvent, MemorizationItem } from "../src/types/db"
import type { Chapter } from "../src/types/quran"

const base: MemorizationItem = {
  id: "a", surah: 1, from_ayah: 1, to_ayah: 7, status: "memorized", confirmed_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
  ease: 2.3, interval_days: 1, repetitions: 0, lapses: 0, due_at: "2026-01-02T00:00:00Z", last_reviewed_at: null,
}
const now = new Date("2026-03-10T10:00:00Z")

describe("revision scheduler", () => {
  it("grows the interval on good ratings", () => {
    let i = applyRating(base, 2, now)
    expect(i.interval_days).toBe(2)
    i = applyRating(i, 2, now)
    expect(i.interval_days).toBe(4)
    i = applyRating(i, 2, now)
    expect(i.interval_days).toBeGreaterThan(4)
  })
  it("resets and flags a forgotten passage", () => {
    const i = applyRating({ ...base, repetitions: 5, interval_days: 30 }, 0, now)
    expect(i.interval_days).toBe(1)
    expect(i.status).toBe("needs_practice")
    expect(i.lapses).toBe(1)
    expect(stateOf(i, now)).toBe("needs_practice")
  })
  it("never lets ease drop below 1.3", () => {
    let i = base
    for (let k = 0; k < 20; k++) i = applyRating(i, 0, now)
    expect(i.ease).toBeGreaterThanOrEqual(1.3)
  })
  it("classifies states", () => {
    expect(stateOf({ ...base, confirmed_at: null }, now)).toBe("new")
    expect(stateOf(base, now)).toBe("due")
    expect(stateOf({ ...base, due_at: "2026-12-01T00:00:00Z", repetitions: 1 }, now)).toBe("recent")
    expect(stateOf({ ...base, due_at: "2026-12-01T00:00:00Z", repetitions: 4 }, now)).toBe("retained")
  })
})

describe("stats", () => {
  const ev = (type: ActivityEvent["type"], at: string, page?: number): ActivityEvent => ({ id: at + type + page, type, at, page })
  it("counts only real data", () => {
    const empty = computeStats([], [], {}, now)
    expect(empty.pagesRead).toBe(0)
    expect(empty.ayahsMemorized).toBe(0)
    expect(empty.streak).toBe(0)
  })
  it("counts unique pages, streak and full surahs", () => {
    const act = [ev("read", "2026-03-10T08:00:00", 1), ev("read", "2026-03-10T09:00:00", 1), ev("read", "2026-03-09T09:00:00", 2), ev("revision", "2026-03-08T09:00:00")]
    const s = computeStats(act, [base], { 1: 7, 2: 286 }, now)
    expect(s.pagesRead).toBe(2)
    expect(s.streak).toBe(3)
    expect(s.surahsMemorized).toBe(1)
    expect(s.ayahsMemorized).toBe(7)
  })
  it("does not count unconfirmed passages", () => {
    const s = computeStats([], [{ ...base, confirmed_at: null }], { 1: 7 }, now)
    expect(s.ayahsMemorized).toBe(0)
    expect(s.surahsMemorized).toBe(0)
  })
})

describe("quran helpers", () => {
  it("clamps pages", () => {
    expect(clampPage(0)).toBe(1)
    expect(clampPage(9999)).toBe(604)
    expect(clampPage(NaN)).toBe(1)
  })
  it("parses verse keys", () => {
    expect(parseVerseKey("2:255")).toEqual({ surah: 2, ayah: 255 })
    expect(parseVerseKey("abc")).toBeNull()
  })
  it("validates passages against verse counts", () => {
    const ch = [{ id: 1, verses_count: 7 }] as Chapter[]
    expect(validatePassage({ surah: 1, from: 1, to: 7 }, ch)).toBeNull()
    expect(validatePassage({ surah: 1, from: 1, to: 8 }, ch)).toMatch(/7/)
    expect(validatePassage({ surah: 1, from: 3, to: 2 }, ch)).toBeTruthy()
    expect(validatePassage({ surah: 9, from: 1, to: 1 }, ch)).toBeTruthy()
  })
  it("formats numbers", () => {
    expect(toArabicIndic(255)).toBe("٢٥٥")
    expect(formatDuration(75)).toBe("01:15")
  })
})
