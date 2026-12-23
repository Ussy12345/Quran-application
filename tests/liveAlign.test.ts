import { describe, expect, it } from "vitest"
import { alignPrefix, confirmedMistakes } from "../src/utils/liveAlign"
import { isMarkOnly, normalizeWord, similarity, tokenize } from "../src/utils/arabic"

// Ordinary Arabic words only, never Quranic text.
const REF = tokenize("ذَهَبَ الْوَلَدُ إِلَى الْمَدْرَسَةِ صَبَاحًا وَقَرَأَ كِتَابًا جَمِيلًا هُنَاكَ")
const h = (s: string) => tokenize(s)

describe("arabic helpers", () => {
  it("normalises marks and letter variants", () => {
    expect(normalizeWord("إِلَى")).toBe("الي")
    expect(normalizeWord("الْمَدْرَسَةِ")).toBe("المدرسه")
  })
  it("recognises mark-only tokens", () => {
    expect(isMarkOnly("\u06D6")).toBe(true)
    expect(isMarkOnly("\u00a0\u06DA")).toBe(true)
    expect(isMarkOnly("كلمة")).toBe(false)
  })
  it("scores similarity sensibly", () => {
    expect(similarity("كتابا", "كتابا")).toBe(1)
    expect(similarity("الصرط", "الصراط")).toBeGreaterThan(0.8)
    expect(similarity("كتاب", "قلم")).toBeLessThan(0.4)
  })
})

describe("live alignment", () => {
  it("follows the reciter word by word", () => {
    const a = alignPrefix(REF, h("ذهب الولد الى المدرسة"))
    expect(a.progress).toBe(4)
    expect(a.states.slice(0, 4)).toEqual(["ok", "ok", "ok", "ok"])
    expect(a.states[4]).toBe("pending")
  })
  it("reaches the end of a perfect recitation with no mistakes", () => {
    const a = alignPrefix(REF, h("ذهب الولد الى المدرسة صباحا وقرأ كتابا جميلا هناك"))
    expect(a.progress).toBe(REF.length)
    expect(confirmedMistakes(a, "strict", true)).toEqual([])
  })
  it("waits until a word is settled before judging it", () => {
    const early = alignPrefix(REF, h("ذهب الولد المدرسة"))
    expect(confirmedMistakes(early, "strict")).toEqual([])
    const later = alignPrefix(REF, h("ذهب الولد المدرسة صباحا وقرأ كتابا"))
    expect(confirmedMistakes(later, "strict")).toEqual([2])
  })
  it("gentle mode forgives a single dropped word, strict does not", () => {
    const a = alignPrefix(REF, h("ذهب الولد المدرسة صباحا وقرأ كتابا جميلا"))
    expect(confirmedMistakes(a, "gentle")).toEqual([])
    expect(confirmedMistakes(a, "strict")).toEqual([2])
  })
  it("gentle mode flags two dropped words in a row", () => {
    const a = alignPrefix(REF, h("ذهب الولد صباحا وقرأ كتابا جميلا هناك"))
    expect(confirmedMistakes(a, "gentle")).toEqual([2, 3])
  })
  it("gentle mode forgives a near-miss but flags a clearly different word", () => {
    const near = alignPrefix(REF, h("ذهب الولد الى المدرسة صباحا وقرأ كتابا جديدا هناك"))
    expect(near.states[7]).toBe("wrong")
    expect(confirmedMistakes(near, "gentle", true)).toEqual([])
    expect(confirmedMistakes(near, "strict", true)).toEqual([7])
    const far = alignPrefix(REF, h("ذهب الولد الى المدرسة صباحا وقرأ كتابا مفتاح هناك"))
    expect(confirmedMistakes(far, "gentle", true)).toEqual([7])
    expect(far.heardFor[7]).toBe("مفتاح")
  })
  it("ignores extra heard words and keeps going", () => {
    const a = alignPrefix(REF, h("ذهب الولد يا الى المدرسة صباحا"))
    expect(a.progress).toBe(5)
    expect(a.states.slice(0, 5)).toEqual(["ok", "ok", "ok", "ok", "ok"])
  })
  it("handles nothing heard yet", () => {
    const a = alignPrefix(REF, [])
    expect(a.progress).toBe(0)
    expect(a.states.every((s) => s === "pending")).toBe(true)
  })

  it("exam mode flags a single dropped word and a clearly different word, but forgives a very close one", () => {
    const dropped = alignPrefix(REF, h("ذهب الولد المدرسة صباحا وقرأ كتابا جميلا"))
    expect(confirmedMistakes(dropped, "gentle")).toEqual([])
    expect(confirmedMistakes(dropped, "exam")).toEqual([2])
    const close = alignPrefix(REF, h("ذهب ولد الى المدرسة صباحا وقرأ كتابا جميلا"))
    expect(close.states[1]).toBe("wrong")
    expect(confirmedMistakes(close, "exam")).toEqual([])
    expect(confirmedMistakes(close, "strict")).toEqual([1])
    const different = alignPrefix(REF, h("ذهب الولد الى المدرسة صباحا وقرأ كتابا جديدا هناك"))
    expect(confirmedMistakes(different, "exam", true)).toEqual([7])
  })
})
