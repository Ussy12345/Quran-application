import type { MemorizationItem } from "@/types/db"

const DAY = 86_400_000

export type RevisionState = "new" | "recent" | "due" | "needs_practice" | "retained"

export function applyRating(
  item: MemorizationItem,
  rating: 0 | 1 | 2 | 3,
  now: Date = new Date()
): MemorizationItem {
  let { ease, interval_days, repetitions, lapses } = item
  if (rating === 0) {
    lapses += 1
    repetitions = 0
    interval_days = 1
    ease = Math.max(1.3, ease - 0.2)
  } else {
    repetitions += 1
    if (rating === 1) ease = Math.max(1.3, ease - 0.15)
    if (rating === 3) ease = ease + 0.1
    if (repetitions === 1) interval_days = rating === 1 ? 1 : 2
    else if (repetitions === 2) interval_days = rating === 1 ? 2 : 4
    else interval_days = Math.max(1, Math.round(interval_days * (rating === 1 ? 1.2 : ease)))
  }
  const due = new Date(now.getTime() + interval_days * DAY)
  return {
    ...item,
    ease,
    interval_days,
    repetitions,
    lapses,
    status: rating === 0 ? "needs_practice" : "memorized",
    last_reviewed_at: now.toISOString(),
    due_at: due.toISOString(),
    updated_at: now.toISOString(),
  }
}

export function stateOf(item: MemorizationItem, now: Date = new Date()): RevisionState {
  if (!item.confirmed_at) return "new"
  if (item.status === "needs_practice") return "needs_practice"
  if (item.due_at && new Date(item.due_at).getTime() <= now.getTime()) return "due"
  if (item.repetitions < 3) return "recent"
  return "retained"
}

export function ayahCount(i: Pick<MemorizationItem, "from_ayah" | "to_ayah">): number {
  return i.to_ayah - i.from_ayah + 1
}
