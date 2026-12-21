import { getRecitations } from "@/services/quran/api"
import type { Reciter } from "@/types/quran"

export interface ReciterEntry {
  label: string
  tagline: string
  match: string[] // lowercase fragments used to find the reciter in the provider's own list
}

/** The four reciters requested in the product spec. IDs are resolved from the provider at runtime. */
export const WANTED: ReciterEntry[] = [
  { label: "Mishary Rashid Alafasy", tagline: "Popular Reciter", match: ["alafasy", "afasy"] },
  { label: "Abdul Rahman Al-Sudais", tagline: "Famous Reciter", match: ["sudais"] },
  { label: "Mahmoud Khalil Al-Hussary", tagline: "Legendary Reciter", match: ["husary", "hussary", "hussari"] },
  { label: "Abdul Basit Abdus Samad", tagline: "Classic Reciter", match: ["abdul basit", "abdulbasit", "abdul baset", "abdulbaset", "abdul_basit"] },
]

export interface ResolvedReciter extends ReciterEntry {
  id: number | null // null => not available from the configured provider
  providerName?: string
  style?: string
}

export async function resolveReciters(): Promise<ResolvedReciter[]> {
  const all = await getRecitations()
  return WANTED.map((w) => {
    const hits = all.filter((r) => w.match.some((m) => r.name.toLowerCase().includes(m)))
    // Prefer the Murattal style when a reciter has several styles.
    const pick: Reciter | undefined =
      hits.find((h) => (h.style ?? "").toLowerCase().includes("murattal")) ?? hits[0]
    return { ...w, id: pick?.id ?? null, providerName: pick?.name, style: pick?.style }
  })
}
