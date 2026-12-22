import { describe, expect, it } from "vitest"
import { buildLines } from "../src/utils/mushaf"
import type { Verse } from "../src/types/quran"

const w = (position: number, text: string, line = 3, type = "word") => ({ position, char_type_name: type, text_uthmani: text, line_number: line, page_number: 3 })
const verse = (words: ReturnType<typeof w>[]): Verse => ({ id: 1, verse_key: "5:2", verse_number: 2, page_number: 3, juz_number: 1, text_uthmani: "x", words })

describe("pause signs no longer become dotted circles", () => {
  it("attaches a lone pause sign to the word before it", () => {
    const lines = buildLines([verse([w(1, "كلمة"), w(2, "\u06D6", 3, "pause"), w(3, "اخرى"), w(4, "2", 3, "end")])])!
    const words = lines.get(3)!.words
    expect(words).toHaveLength(3)
    expect(words[0].text).toBe("كلمة\u00a0\u06D6")
    expect(words[2].end).toBe(true)
  })
  it("gives a lone mark at the start of a line something to sit on", () => {
    const lines = buildLines([verse([w(1, "\u06D6", 4, "pause"), w(2, "كلمة", 4)])])!
    expect(lines.get(4)!.words[0].text).toBe("\u00a0\u06D6")
  })
  it("removes stray dotted-circle characters", () => {
    const lines = buildLines([verse([w(1, "\u25CCكلمة")])])!
    expect(lines.get(3)!.words[0].text).toBe("كلمة")
  })
})
