export interface ResolvedReciter {
  label: string
  tagline: string
  id: number | null // null => unavailable
  providerName?: string
  style?: string
}

/** Provider ids start at 1001 so they never clash with the content API's own reciter ids. */
export const RECITER_ID_BASE = 1000

// One entry per line (scripts/verify-reciters.mjs reads this list). `folder` is the EveryAyah folder name.
const CATALOG: { label: string; tagline: string; folder: string }[] = [
  { label: "Mishary Rashid Alafasy", tagline: "Popular reciter · Kuwait", folder: "Alafasy_128kbps" },
  { label: "Abdul Rahman Al-Sudais", tagline: "Imam of Masjid al-Haram", folder: "Abdurrahmaan_As-Sudais_192kbps" },
  { label: "Saud Al-Shuraim", tagline: "Imam of Masjid al-Haram", folder: "Saood_ash-Shuraym_128kbps" },
  { label: "Maher Al-Muaiqly", tagline: "Imam of Masjid al-Haram", folder: "Maher_AlMuaiqly_64kbps" },
  { label: "Mahmoud Khalil Al-Hussary", tagline: "Legendary reciter · Egypt", folder: "Husary_128kbps" },
  { label: "Abdul Basit Abdus Samad", tagline: "Classic reciter · Egypt", folder: "Abdul_Basit_Murattal_192kbps" },
  { label: "Mohamed Siddiq Al-Minshawi", tagline: "Classic reciter · Egypt", folder: "Minshawy_Murattal_128kbps" },
  { label: "Ali Al-Hudhaify", tagline: "Imam of Masjid an-Nabawi", folder: "Hudhaify_128kbps" },
  { label: "Abu Bakr Al-Shatri", tagline: "Reciter · Saudi Arabia", folder: "Abu_Bakr_Ash-Shaatree_128kbps" },
  { label: "Hani Ar-Rifai", tagline: "Reciter · Saudi Arabia", folder: "Hani_Rifai_192kbps" },
  { label: "Saad Al-Ghamdi", tagline: "Reciter · Saudi Arabia", folder: "Ghamadi_40kbps" },
  { label: "Ahmed Al-Ajmi", tagline: "Reciter · Kuwait", folder: "Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net" },
  { label: "Nasser Al-Qatami", tagline: "Reciter · Saudi Arabia", folder: "Nasser_Alqatami_128kbps" },
  { label: "Yasser Ad-Dosari", tagline: "Reciter · Saudi Arabia", folder: "Yasser_Ad-Dussary_128kbps" },
  { label: "Abdullah Basfar", tagline: "Reciter · Saudi Arabia", folder: "Abdullah_Basfar_192kbps" },
]

export function reciterFolder(id: number): string | undefined {
  return CATALOG[id - RECITER_ID_BASE - 1]?.folder
}

/** Bit rate from the folder name, e.g. "Alafasy_128kbps" -> 128. */
export function reciterKbps(id: number): number {
  const m = /(\d+)kbps/.exec(reciterFolder(id) ?? "")
  return m ? Number(m[1]) : 128
}

/** Rough size of the whole Quran for a reciter, assuming about 6.5 hours of recitation. An estimate only. */
export function estimateAudioMB(id: number): number {
  return Math.round(((reciterKbps(id) * 1000) / 8) * 6.5 * 3600 / 1e6)
}

export function reciterCount(): number {
  return CATALOG.length
}

export async function resolveReciters(): Promise<ResolvedReciter[]> {
  return CATALOG.map((c, i) => ({ label: c.label, tagline: c.tagline, id: RECITER_ID_BASE + 1 + i }))
}
