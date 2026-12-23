import { describe, expect, it } from "vitest"
import { alignPrefix } from "../src/utils/liveAlign"
import { tokenize } from "../src/utils/arabic"
import { buildTestWords, countRuns, evaluate, MAX_MISTAKES } from "../src/utils/memTest"

// Ordinary Arabic words only, never Quranic text.
const TEXT = "ذهب الولد الى المدرسة صباحا وقرا كتابا جميلا هناك واكل طعاما لذيذا"
const verses = [{ verse_key: "9:1", verse_number: 1, text_uthmani: TEXT }]
const words = buildTestWords(verses)
const norms = words.map((w) => w.norm)
const run = (heard: string) => evaluate(alignPrefix(norms, tokenize(heard)), words.length, "strict")
const without = (...idx: number[]) => tokenize(TEXT).filter((_, i) => !idx.includes(i)).join(" ")

describe("memorization test", () => {
  it("builds words and attaches lone pause signs to the word before", () => {
    const w = buildTestWords([{ verse_key: "9:2", verse_number: 2, text_uthmani: "كلمة \u06D6 اخرى" }])
    expect(w).toHaveLength(2)
    expect(w[0].text).toBe("كلمة\u00a0\u06D6")
  })
  it("allows 3 mistakes", () => {
    expect(MAX_MISTAKES).toBe(3)
    const r = run(without(1, 4, 8))
    expect(r.mistakes).toHaveLength(3)
    expect(r.outcome).toBe("passed")
  })
  it("fails with a 4th mistake", () => {
    const r = run(without(1, 3, 5, 8))
    expect(r.mistakes.length).toBeGreaterThan(3)
    expect(r.outcome).toBe("failed")
  })
  it("passes a perfect recitation", () => {
    const r = run(TEXT)
    expect(r.mistakes).toEqual([])
    expect(r.outcome).toBe("passed")
  })
  it("keeps running while the recitation is unfinished", () => {
    expect(run(tokenize(TEXT).slice(0, 5).join(" ")).outcome).toBe("running")
    expect(run("").outcome).toBe("running")
  })
  it("tolerates the last word being cut off", () => {
    expect(run(tokenize(TEXT).slice(0, -1).join(" ")).outcome).toBe("passed")
  })

  it("counts neighbouring wrong words as one mistake", () => {
    expect(countRuns([])).toBe(0)
    expect(countRuns([4, 5, 6])).toBe(1)
    expect(countRuns([4, 6, 9])).toBe(3)
    expect(countRuns([6, 5, 5, 9])).toBe(2)
  })
})
