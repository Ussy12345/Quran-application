import { isMarkOnly, normalizeWord } from "./arabic"
import { confirmedMistakes, type Aligned, type Strictness } from "./liveAlign"

/** At most this many mistakes are allowed; the next one means the passage must be repeated. */
export const MAX_MISTAKES = 3

export interface TestWord { ayah: number; key: string; text: string; norm: string }

/** The words of a passage in reading order. Lone pause signs are attached to the word before them. */
export function buildTestWords(verses: { verse_key: string; verse_number: number; text_uthmani: string }[]): TestWord[] {
  const out: TestWord[] = []
  for (const v of verses) {
    let prev: TestWord | null = null
    for (const tok of v.text_uthmani.split(/\s+/).filter(Boolean)) {
      const t = tok.replace(/\u25cc/g, "")
      if (isMarkOnly(t)) { if (prev) prev.text += "\u00a0" + t; continue }
      const norm = normalizeWord(t)
      if (!norm) continue
      prev = { ayah: v.verse_number, key: v.verse_key, text: t, norm }
      out.push(prev)
    }
  }
  return out
}

export type Outcome = "running" | "passed" | "failed"

/** Judges the test so far. Fails the moment there are more than MAX_MISTAKES, passes once the end is reached. */
export function evaluate(al: Aligned, total: number, mode: Strictness): { mistakes: number[]; outcome: Outcome; finished: boolean } {
  const tolerance = total >= 6 ? 1 : 0 // the last word is often cut off by speech recognition
  const finished = total > 0 && al.progress >= total - tolerance
  const mistakes = confirmedMistakes(al, mode, finished)
  const outcome: Outcome = mistakes.length > MAX_MISTAKES ? "failed" : finished ? "passed" : "running"
  return { mistakes, outcome, finished }
}

/** Neighbouring wrong words count as ONE mistake: skipping two words in a row is one slip, not two. */
export function countRuns(indices: number[]): number {
  const sorted = [...new Set(indices)].sort((a, b) => a - b)
  let runs = 0
  sorted.forEach((n, i) => { if (i === 0 || n !== sorted[i - 1] + 1) runs++ })
  return runs
}
