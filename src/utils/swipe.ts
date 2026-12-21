export interface Pt { x: number; y: number }

/**
 * Decides whether a finger movement is a page-turn swipe.
 * Swiping right turns to the NEXT page (the Mushaf reads right to left); swiping left goes back.
 */
export function swipeDirection(start: Pt, now: Pt, minDx = 40, ratio = 1.3): "next" | "prev" | null {
  const dx = now.x - start.x
  const dy = now.y - start.y
  if (Math.abs(dx) < minDx || Math.abs(dx) < Math.abs(dy) * ratio) return null
  return dx > 0 ? "next" : "prev"
}
