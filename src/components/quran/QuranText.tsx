import { useSigns } from "@/hooks/useSigns"
import { hasSigns, stripSigns } from "@/utils/signs"

/** Quran text where words with small signs are drawn with a font that draws those signs correctly. */
export default function QuranText({ text }: { text: string }) {
  const { hideSigns } = useSigns()
  return (
    <>
      {text.split(/(\s+)/).map((p, i) =>
        !hasSigns(p) ? p : hideSigns ? stripSigns(p) : <span key={i} className="qh-alt">{p}</span>
      )}
    </>
  )
}
