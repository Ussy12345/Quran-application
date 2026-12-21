import { useEffect, useState } from "react"
import { Select } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { useAsync } from "@/hooks/useAsync"
import { getChapters } from "@/services/quran/api"
import { validatePassage } from "@/utils/quran"
import type { Passage } from "@/types/quran"

/** Surah + Ayah range picker, validated against the provider's verse counts. */
export default function PassagePicker({ value, onChange }: { value: Passage; onChange: (p: Passage, error: string | null) => void }) {
  const { data: chapters } = useAsync(getChapters, [])
  const [from, setFrom] = useState(String(value.from))
  const [to, setTo] = useState(String(value.to))
  useEffect(() => { setFrom(String(value.from)); setTo(String(value.to)) }, [value.from, value.to, value.surah])
  const ch = chapters?.find((c) => c.id === value.surah)

  function emit(p: Passage) {
    onChange(p, chapters ? validatePassage(p, chapters) : null)
  }
  return (
    <div className="grid grid-cols-[1fr_5rem_5rem] gap-2">
      <Select aria-label="Surah" value={value.surah} onChange={(e) => emit({ surah: Number(e.target.value), from: 1, to: 1 })}>
        {(chapters ?? []).map((c) => <option key={c.id} value={c.id}>{c.id}. {c.name_simple}</option>)}
        {!chapters && <option value={value.surah}>Surah {value.surah}</option>}
      </Select>
      <Input aria-label="From Ayah" inputMode="numeric" value={from} placeholder="From"
        onChange={(e) => { setFrom(e.target.value); const n = Number(e.target.value); if (n) emit({ ...value, from: n, to: Math.max(value.to, n) }) }} />
      <Input aria-label="To Ayah" inputMode="numeric" value={to} placeholder="To"
        onChange={(e) => { setTo(e.target.value); const n = Number(e.target.value); if (n) emit({ ...value, to: n }) }} />
      {ch && <p className="col-span-3 text-xs text-muted-foreground">{ch.name_simple} has {ch.verses_count} Ayahs.</p>}
    </div>
  )
}
