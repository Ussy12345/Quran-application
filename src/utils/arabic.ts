/** Arabic normalisation used ONLY to compare what was heard with the reference. Never used for display. */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u08D3-\u08FF\u0640]/g
const NON_LETTER = /[^\u0621-\u063A\u0641-\u064A\u0671\s]/g
const FOLD: Record<string, string> = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ئ": "ي", "ؤ": "و", "ة": "ه" }

export function normalizeWord(w: string): string {
  return w.replace(MARKS, "").replace(/[أإآٱىئؤة]/g, (c) => FOLD[c]).replace(NON_LETTER, "").trim()
}

export function tokenize(text: string): string[] {
  return text.split(/\s+/).map(normalizeWord).filter(Boolean)
}

/** True when a token has no letters at all (pause signs, small letters, ornaments). */
export function isMarkOnly(text: string): boolean {
  const t = text.replace(/[\s\u00a0\u200c\u200d\u25cc]/g, "")
  return t.length > 0 && normalizeWord(t) === ""
}

/** 0..1 similarity based on the longest common subsequence of letters. */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0
  const m = a.length, n = b.length
  let prev = new Array<number>(n + 1).fill(0)
  for (let i = 1; i <= m; i++) {
    const cur = new Array<number>(n + 1).fill(0)
    for (let j = 1; j <= n; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1])
    prev = cur
  }
  return (2 * prev[n]) / (m + n)
}
