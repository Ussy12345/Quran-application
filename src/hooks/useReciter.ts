import { useMemo } from "react"
import { usePrefs } from "@/app/prefs"
import { useAsync } from "./useAsync"
import { resolveReciters, type ResolvedReciter } from "@/services/audio/reciters"

export function useReciter() {
  const { prefs, update } = usePrefs()
  const { data, loading, error, reload } = useAsync(resolveReciters, [])
  const selected: ResolvedReciter | undefined = useMemo(() => {
    if (!data) return undefined
    return data.find((r) => r.label === prefs.reciter_name && r.id !== null) ?? data.find((r) => r.id !== null)
  }, [data, prefs.reciter_name])
  return { reciters: data ?? [], selected, loading, error, reload, select: (label: string) => update({ reciter_name: label }) }
}
