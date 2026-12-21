import { describe, expect, it } from "vitest"
import { swipeDirection } from "../src/utils/swipe"

describe("swipeDirection", () => {
  const o = { x: 200, y: 400 }
  it("swipe right = next page, swipe left = previous page", () => {
    expect(swipeDirection(o, { x: 270, y: 405 })).toBe("next")
    expect(swipeDirection(o, { x: 120, y: 395 })).toBe("prev")
  })
  it("ignores short moves and mostly-vertical scrolling", () => {
    expect(swipeDirection(o, { x: 220, y: 400 })).toBeNull()
    expect(swipeDirection(o, { x: 260, y: 520 })).toBeNull()
    expect(swipeDirection(o, { x: 200, y: 700 })).toBeNull()
  })
  it("accepts a slightly diagonal swipe", () => {
    expect(swipeDirection(o, { x: 280, y: 450 })).toBe("next")
  })
})
