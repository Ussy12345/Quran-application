import { similarity } from "./arabic"

export type WordState = "pending" | "ok" | "wrong" | "skipped"
export type Strictness = "gentle" | "exam" | "strict"

export interface Aligned {
  states: WordState[]            // one per reference word
  sims: number[]                 // similarity of the heard word to the reference word (0 when skipped/pending)
  heardFor: (string | null)[]    // the word that was heard instead
  progress: number               // index of the next reference word expected
}

const MATCH = 0.8
const SUB = 0.4
const SETTLE = 3                  // a word is only judged once this many words have been recited after it

/**
 * Aligns what has been heard so far to the START of the reference (a "prefix" alignment).
 * Reference words that were not reached stay "pending".
 */
export function alignPrefix(ref: string[], heard: string[]): Aligned {
  const n = heard.length
  const m = Math.min(ref.length, n * 2 + 12)
  const states: WordState[] = new Array(ref.length).fill("pending")
  const sims: number[] = new Array(ref.length).fill(0)
  const heardFor: (string | null)[] = new Array(ref.length).fill(null)
  if (n === 0 || m === 0) return { states, sims, heardFor, progress: 0 }

  const cache = new Map<number, number>()
  const sim = (i: number, j: number) => {
    const k = i * 4096 + j
    let v = cache.get(k)
    if (v === undefined) { v = similarity(heard[i], ref[j]); cache.set(k, v) }
    return v
  }
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const op: string[][] = Array.from({ length: n + 1 }, () => new Array<string>(m + 1).fill(""))
  for (let j = 1; j <= m; j++) { dp[0][j] = j; op[0][j] = "D" }
  for (let i = 1; i <= n; i++) { dp[i][0] = i; op[i][0] = "I" }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = sim(i - 1, j - 1)
      const sub = s >= MATCH ? (1 - s) * 0.5 : s >= SUB ? 1 : 2
      let best = dp[i - 1][j - 1] + sub, o = "S"
      if (dp[i][j - 1] + 1 < best) { best = dp[i][j - 1] + 1; o = "D" }
      if (dp[i - 1][j] + 1 < best) { best = dp[i - 1][j] + 1; o = "I" }
      dp[i][j] = best; op[i][j] = o
    }
  }
  let jStar = 0
  for (let j = 0; j <= m; j++) if (dp[n][j] <= dp[n][jStar]) jStar = j

  let i = n, j = jStar
  while (i > 0 || j > 0) {
    const o = op[i][j]
    if (o === "S") {
      const s = sim(i - 1, j - 1)
      states[j - 1] = s >= MATCH ? "ok" : "wrong"
      sims[j - 1] = s
      heardFor[j - 1] = heard[i - 1]
      i--; j--
    } else if (o === "D") { states[j - 1] = "skipped"; j-- }
    else i--
  }
  return { states, sims, heardFor, progress: jStar }
}

/**
 * Which reference words are mistakes? Only words followed by at least SETTLE recited words are judged,
 * unless `final` is true (the recitation has ended).
 * "gentle" forgives near-misses and single dropped words, because speech recognition often does the same.
 * "exam" (used by the Hifz test) flags every dropped word and any word that is clearly different.
 */
export function confirmedMistakes(al: Aligned, mode: Strictness, final = false): number[] {
  const out: number[] = []
  const limit = final ? al.progress : al.progress - SETTLE
  for (let i = 0; i < limit; i++) {
    const st = al.states[i]
    if (st === "wrong") {
      // gentle forgives near-misses; exam forgives only very close ones; strict forgives none
      const forgive = mode === "strict" ? 1.01 : mode === "exam" ? 0.65 : 0.55
      if (al.sims[i] < forgive) out.push(i)
    } else if (st === "skipped") {
      // gentle forgives one dropped word; exam and strict do not
      if (mode !== "gentle" || al.states[i - 1] === "skipped" || al.states[i + 1] === "skipped") out.push(i)
    }
  }
  return out
}
