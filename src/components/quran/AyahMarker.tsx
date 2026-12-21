import { toArabicIndic } from "@/utils/quran"

/** End-of-Ayah rosette with the Arabic-Indic number inside (green). Drawn as SVG so it renders the same on every phone. */
export default function AyahMarker({ n }: { n: number; variant?: "gold" | "mushaf" }) {
  const fs = n >= 100 ? 11 : n >= 10 ? 13.5 : 16
  const petals = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI
    return [20 + 14.6 * Math.cos(a), 20 + 14.6 * Math.sin(a)] as const
  })
  const fill = "var(--ayah-fill, #E4F1E8)"
  const ring = "var(--ayah-ring, #2F7D5B)"
  return (
    <svg role="img" aria-label={`Ayah ${n}`} viewBox="0 0 40 40" width="1.05em" height="1.05em"
      style={{ display: "inline-block", verticalAlign: "-0.22em", margin: "0 0.08em", overflow: "visible" }}>
      {petals.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.3} fill={fill} stroke={ring} strokeWidth={1.4} />)}
      <circle cx={20} cy={20} r={15} fill={fill} />
      <circle cx={20} cy={20} r={12.2} fill="none" stroke={ring} strokeWidth={1.2} />
      <text x={20} y={20.5} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={700}
        fontFamily="'Noto Naskh Arabic', serif" fill="var(--ayah-num, #1B4D38)" style={{ WebkitTextStroke: 0 }}>{toArabicIndic(n)}</text>
    </svg>
  )
}
