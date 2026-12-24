import { describe, expect, it } from "vitest"
import { attachTajweed, canonicalRule, parseTajweed, RULES, rulesIn } from "../src/utils/tajweed"

// Placeholder words and rules only, never Quranic text.
describe("tajweed markup", () => {
  it("parses coloured and plain pieces (quoted or unquoted class names)", () => {
    const segs = parseTajweed('كلمة <tajweed class=qalqalah>قْ</tajweed>ول <tajweed class="ghunnah">نّ</tajweed> <span class=end>١</span>')
    expect(segs.map((s) => s.rule)).toEqual([undefined, "qalqalah", undefined, "ghunnah", undefined, "end"])
    expect(segs.map((s) => s.text).join("")).toBe("كلمة قْول نّ ١")
  })
  it("understands the other common spellings of the rule names", () => {
    expect(canonicalRule("idghaam_no_ghunnah")).toBe("idgham_wo_ghunnah")
    expect(canonicalRule("madd_munfasil")).toBe("madda_permissible")
    expect(canonicalRule("hamzat_wasl")).toBe("ham_wasl")
    expect(canonicalRule("ghunnah")).toBe("ghunnah")
  })
  it("every rule has a colour, an English and an Arabic name", () => {
    expect(new Set(RULES.map((r) => r.key)).size).toBe(RULES.length)
    for (const r of RULES) { expect(r.color).toMatch(/^#[0-9A-F]{6}$/i); expect(r.en).toBeTruthy(); expect(r.ar).toBeTruthy(); expect(r.note).toBeTruthy() }
  })
})

describe("attaching Tajweed to words", () => {
  const words = () => [
    { char_type_name: "word", text_uthmani: "كلمة" },
    { char_type_name: "word", text_uthmani: "قْول" },
    { char_type_name: "end", text_uthmani: "١" },
  ] as { char_type_name: string; text_uthmani?: string; tj?: { text: string; rule?: string }[] }[]

  it("gives each word its coloured pieces and ignores the Ayah number", () => {
    const w = words()
    expect(attachTajweed(w, "كلمة <tajweed class=qalqalah>قْ</tajweed>ول <span class=end>١</span>")).toBe(true)
    expect(w[0].tj).toEqual([{ text: "كلمة", rule: undefined }])
    expect(w[1].tj).toEqual([{ text: "قْ", rule: "qalqalah" }, { text: "ول", rule: undefined }])
    expect(w[2].tj).toBeUndefined()
    expect(rulesIn(w.map((x) => x.tj)).map((r) => r.key)).toEqual(["qalqalah"])
  })
  it("a rule that crosses a space is split between the two words", () => {
    const w = [{ char_type_name: "word", text_uthmani: "كلمن" }, { char_type_name: "word", text_uthmani: "ينظر" }] as { char_type_name: string; text_uthmani?: string; tj?: { text: string; rule?: string }[] }[]
    expect(attachTajweed(w, "كلم<tajweed class=idgham_ghunnah>ن </tajweed><tajweed class=idgham_ghunnah>ي</tajweed>نظر")).toBe(true)
    expect(w[0].tj?.[1]).toEqual({ text: "ن", rule: "idgham_ghunnah" })
    expect(w[1].tj?.[0]).toEqual({ text: "ي", rule: "idgham_ghunnah" })
  })
  it("refuses to colour anything when the markup does not match the words", () => {
    const w = words()
    expect(attachTajweed(w, "كلمة اخرى <span class=end>١</span>")).toBe(false)
    expect(w[0].tj).toBeUndefined()
  })
  it("a lone pause sign lines up with a lone pause sign", () => {
    const w = [{ char_type_name: "word", text_uthmani: "كلمة" }, { char_type_name: "pause", text_uthmani: "\u06D6" }, { char_type_name: "word", text_uthmani: "اخرى" }] as { char_type_name: string; text_uthmani?: string; tj?: { text: string; rule?: string }[] }[]
    expect(attachTajweed(w, "كلمة \u06D6 اخرى")).toBe(true)
    expect(w[1].tj?.[0].text).toBe("\u06D6")
  })
})
