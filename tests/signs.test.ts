import { describe, expect, it } from "vitest"
import { hasSigns, stripSigns } from "../src/utils/signs"

describe("small signs", () => {
  it("finds words that contain the signs the old font draws as dotted circles", () => {
    for (const cp of ["\u06DF", "\u06ED", "\u06E3", "\u06EA", "\u06EB"]) expect(hasSigns("كلمة" + cp)).toBe(true)
    expect(hasSigns("كلمة")).toBe(false)
    expect(hasSigns("كَلِمَةٌ")).toBe(false)
  })
  it("only removes those signs when asked to, never letters or vowels", () => {
    expect(stripSigns("كَلِمَةًۭا")).toBe("كَلِمَةًا")
    expect(stripSigns("عادي")).toBe("عادي")
  })
})
