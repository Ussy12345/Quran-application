import { normalizeWord } from "./arabic"
import type { Seg } from "@/types/quran"

export interface TajweedRule { key: string; en: string; ar: string; color: string; note: string }

/**
 * The rules shown by the Tajweed colours. The data comes from the Quran content provider's own Tajweed markup;
 * the explanations are short reminders, not a replacement for a teacher.
 */
export const RULES: TajweedRule[] = [
  { key: "ghunnah", en: "Ghunnah", ar: "الغنة", color: "#E07B00", note: "A nasal sound, held for about two counts, on a noon or meem with shaddah." },
  { key: "idgham_ghunnah", en: "Idgham with ghunnah", ar: "إدغام بغنة", color: "#169777", note: "A noon sakinah or tanween merges into the next letter with a nasal sound." },
  { key: "idgham_wo_ghunnah", en: "Idgham without ghunnah", ar: "إدغام بغير غنة", color: "#169200", note: "A noon sakinah or tanween merges into the next letter without the nasal sound." },
  { key: "idgham_shafawi", en: "Idgham shafawi", ar: "إدغام شفوي", color: "#58B800", note: "A meem sakinah merges into a following meem." },
  { key: "idgham_mutajanisayn", en: "Idgham mutajanisayn", ar: "إدغام متجانسين", color: "#8A8A8A", note: "A silent letter merges into a letter from the same articulation point." },
  { key: "idgham_mutaqaribayn", en: "Idgham mutaqaribayn", ar: "إدغام متقاربين", color: "#8A8A8A", note: "A silent letter merges into a letter with a close articulation point." },
  { key: "ikhfa", en: "Ikhfa", ar: "الإخفاء", color: "#9400A8", note: "A noon sakinah or tanween is hidden, with a nasal sound, before certain letters." },
  { key: "ikhfa_shafawi", en: "Ikhfa shafawi", ar: "إخفاء شفوي", color: "#D500B7", note: "A meem sakinah is hidden, with a nasal sound, before the letter baa." },
  { key: "iqlab", en: "Iqlab", ar: "الإقلاب", color: "#1FA3E8", note: "A noon sakinah or tanween before baa changes to a hidden meem with a nasal sound." },
  { key: "qalqalah", en: "Qalqalah", ar: "القلقلة", color: "#D6000F", note: "An echo sound when qaf, taa, baa, jeem or daal carries a sukoon." },
  { key: "madda_normal", en: "Natural madd", ar: "المد الطبيعي", color: "#4F6BFF", note: "The natural lengthening of a vowel, two counts." },
  { key: "madda_permissible", en: "Permissible madd (jaiz / munfasil)", ar: "المد الجائز", color: "#2F45E8", note: "A madd whose length is permitted to vary, for example munfasil or when stopping. Ask your teacher for the exact length you recite." },
  { key: "madda_obligatory", en: "Obligatory madd (muttasil)", ar: "المد الواجب المتصل", color: "#1E3BB5", note: "A long vowel followed by hamzah in the same word. It must be lengthened more than the natural madd." },
  { key: "madda_necessary", en: "Necessary madd (lazim)", ar: "المد اللازم", color: "#0A1A8F", note: "The longest madd, six counts." },
  { key: "ham_wasl", en: "Hamzat al-wasl", ar: "همزة الوصل", color: "#8A8A8A", note: "Pronounced only when starting on it; dropped when joined to the word before." },
  { key: "laam_shamsiyah", en: "Lam shamsiyyah", ar: "اللام الشمسية", color: "#8A8A8A", note: "The lam of ال is not pronounced; the next letter is doubled." },
  { key: "slnt", en: "Silent letter", ar: "حرف لا يُنطق", color: "#8A8A8A", note: "A written letter that is not pronounced." },
]

const ALIASES: Record<string, string> = {
  idghaam_ghunnah: "idgham_ghunnah", idghaam_no_ghunnah: "idgham_wo_ghunnah", idghaam_shafawi: "idgham_shafawi",
  idghaam_mutajaanisain: "idgham_mutajanisayn", idghaam_mutaqaaribain: "idgham_mutaqaribayn",
  madd_2: "madda_normal", madd_246: "madda_permissible", madd_munfasil: "madda_permissible", madd_muttasil: "madda_obligatory", madd_6: "madda_necessary",
  hamzat_wasl: "ham_wasl", lam_shamsiyyah: "laam_shamsiyah", silent: "slnt",
}
export const canonicalRule = (cls: string): string => ALIASES[cls] ?? cls
export const ruleInfo = (key: string): TajweedRule | undefined => RULES.find((r) => r.key === canonicalRule(key))
export const RULE_COLOR: Record<string, string> = Object.fromEntries(RULES.map((r) => [r.key, r.color]))

const TAG = /<(tajweed|span)\b([^>]*)>([\s\S]*?)<\/\1>/g
const classOf = (attrs: string) => /class\s*=\s*"?([\w-]+)"?/.exec(attrs)?.[1]
const stripTags = (s: string) => s.replace(/<[^>]*>/g, "")

/** Turns the provider's markup ("<tajweed class=ghunnah>نّ</tajweed>…") into plain/coloured pieces. */
export function parseTajweed(markup: string): Seg[] {
  const out: Seg[] = []
  let last = 0
  for (const m of markup.matchAll(TAG)) {
    const at = m.index ?? 0
    if (at > last) out.push({ text: stripTags(markup.slice(last, at)) })
    const cls = classOf(m[2])
    out.push({ text: stripTags(m[3]), rule: cls ? canonicalRule(cls) : undefined })
    last = at + m[0].length
  }
  if (last < markup.length) out.push({ text: stripTags(markup.slice(last)) })
  return out.filter((s) => s.text)
}

interface Token { segs: Seg[]; norm: string }

function tokens(segs: Seg[]): Token[] {
  const chars: { ch: string; rule?: string }[] = []
  for (const s of segs) for (const ch of s.text) chars.push({ ch, rule: s.rule })
  const out: Token[] = []
  let cur: typeof chars = []
  const flush = () => {
    if (!cur.length) return
    if (!cur.some((c) => c.rule === "end")) { // the Ayah-number marker is not a word
      const parts: Seg[] = []
      for (const c of cur) {
        const lastPart = parts[parts.length - 1]
        if (lastPart && lastPart.rule === c.rule) lastPart.text += c.ch
        else parts.push({ text: c.ch, rule: c.rule })
      }
      out.push({ segs: parts, norm: normalizeWord(parts.map((p) => p.text).join("")) })
    }
    cur = []
  }
  for (const c of chars) { if (/\s/.test(c.ch)) flush(); else cur.push(c) }
  flush()
  return out
}

/**
 * Gives each word of a verse its coloured pieces. Returns false (and changes nothing) when the markup does not line up
 * with the words, so a wrong colour can never end up on the wrong word.
 */
export function attachTajweed(words: { char_type_name: string; text_uthmani?: string; tj?: Seg[] }[], markup: string): boolean {
  const toks = tokens(parseTajweed(markup))
  const result: (Seg[] | undefined)[] = []
  let j = 0
  for (const w of words) {
    if (w.char_type_name === "end") { result.push(undefined); continue }
    const wn = normalizeWord(w.text_uthmani ?? "")
    if (wn === "") {
      if (j < toks.length && toks[j].norm === "") { result.push(toks[j].segs); j++ } else result.push(undefined)
      continue
    }
    while (j < toks.length && toks[j].norm === "") j++
    if (j < toks.length && toks[j].norm === wn) { result.push(toks[j].segs); j++ } else return false
  }
  words.forEach((w, i) => { w.tj = result[i] })
  return true
}

/** The rules that appear in a list of coloured words, in first-seen order. */
export function rulesIn(tjs: (Seg[] | undefined)[]): TajweedRule[] {
  const seen = new Set<string>()
  for (const tj of tjs) for (const s of tj ?? []) if (s.rule && RULE_COLOR[s.rule]) seen.add(s.rule)
  return [...seen].map((k) => ruleInfo(k)!).filter(Boolean)
}
