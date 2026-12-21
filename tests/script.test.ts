import { describe, expect, it } from "vitest"
import { applyScript } from "../src/services/quran/api"
import type { Verse } from "../src/types/quran"

// Placeholder strings only, never Quranic text.
const v = (extra: Partial<Verse> = {}): Verse => ({ id: 1, verse_key: "1:1", verse_number: 1, page_number: 1, juz_number: 1, text_uthmani: "MADINAH", ...extra })

describe("Quran script switch", () => {
  it("leaves the Madinah text untouched", () => {
    const x = [v()]
    expect(applyScript(x, "madinah")).toBe(x)
  })
  it("shows the Indo-Pak text (verse and words) when the provider sends it", () => {
    const out = applyScript([v({ text_indopak: "INDOPAK", words: [{ position: 1, char_type_name: "word", text_uthmani: "A", text_indopak: "B", line_number: 1 }] })], "indopak")
    expect(out[0].text_uthmani).toBe("INDOPAK")
    expect(out[0].words?.[0].text_uthmani).toBe("B")
  })
  it("refuses to pretend when the provider sent no Indo-Pak text", () => {
    expect(() => applyScript([v()], "indopak")).toThrow(/not available/)
  })
})
