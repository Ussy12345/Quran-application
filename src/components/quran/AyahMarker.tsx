import { toArabicIndic } from "@/utils/quran"

export default function AyahMarker({ n, variant = "gold" }: { n: number; variant?: "gold" | "mushaf" }) {
  if (variant === "mushaf") {
    return (
      <span aria-label={`Ayah ${n}`}
        className="mx-[0.12em] inline-grid size-[1.5em] place-items-center rounded-full align-middle leading-none"
        style={{ fontSize: "0.62em", border: "1.5px solid #B3342B", boxShadow: "inset 0 0 0 2px var(--page-paper, #FFF8E6), inset 0 0 0 3px #B3342B" }}>
        {toArabicIndic(n)}
      </span>
    )
  }
  return (
    <span aria-label={`Ayah ${n}`}
      className="mx-1 inline-grid size-[1.7em] place-items-center rounded-full border border-gold align-middle font-sans text-[0.55em] leading-none text-gold">
      {toArabicIndic(n)}
    </span>
  )
}
