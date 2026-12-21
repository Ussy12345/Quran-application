import { describe, expect, it } from "vitest"
import { reciterCount, reciterFolder, resolveReciters } from "../src/services/audio/reciters"

describe("reciter library", () => {
  it("has 15 reciters with unique ids, labels and folders, including Maher Al-Muaiqly", async () => {
    const r = await resolveReciters()
    expect(r).toHaveLength(15)
    expect(reciterCount()).toBe(15)
    expect(new Set(r.map((x) => x.id)).size).toBe(15)
    expect(new Set(r.map((x) => x.label)).size).toBe(15)
    expect(new Set(r.map((x) => reciterFolder(x.id!))).size).toBe(15)
    expect(r.some((x) => x.label === "Maher Al-Muaiqly")).toBe(true)
  })
  it("keeps the saved default reciter name valid", async () => {
    expect((await resolveReciters()).some((x) => x.label === "Mishary Rashid Alafasy")).toBe(true)
  })
  it("returns nothing for an unknown id", () => {
    expect(reciterFolder(5)).toBeUndefined()
  })
})
