import { RULE_COLOR } from "@/utils/tajweed"
import type { Seg } from "@/types/quran"

/** A word with its Tajweed colours. Falls back to the plain text whenever the pieces do not match the text exactly. */
export default function TajWord({ text, tj, on }: { text: string; tj?: Seg[]; on: boolean }) {
  if (!on || !tj?.length) return <>{text}</>
  const main = tj.map((s) => s.text).join("")
  if (!text.startsWith(main)) return <>{text}</>
  return (
    <>
      {tj.map((s, i) => (s.rule && RULE_COLOR[s.rule] ? <span key={i} style={{ color: RULE_COLOR[s.rule] }}>{s.text}</span> : s.text))}
      {text.slice(main.length)}
    </>
  )
}
