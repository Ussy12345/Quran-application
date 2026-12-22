import { describe, expect, it } from "vitest"
import { mergeResults } from "../src/hooks/useSpeech"

describe("mergeResults", () => {
  it("joins separate pieces (desktop style)", () => {
    expect(mergeResults(["one two", "three four"])).toBe("one two three four")
  })
  it("keeps only the longest when each result repeats the phrase so far (Android style)", () => {
    expect(mergeResults(["one", "one two", "one two three"])).toBe("one two three")
  })
  it("ignores empty results", () => {
    expect(mergeResults(["", "  ", "one"])).toBe("one")
  })
})
