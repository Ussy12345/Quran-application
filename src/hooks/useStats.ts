import { useAsync } from "./useAsync"
import { useLive } from "./useLive"
import { getChapters } from "@/services/quran/api"
import { listActivity, listItems } from "@/services/offline/repo"
import { computeStats, type Stats } from "@/utils/stats"

export function useStats(): { stats: Stats | null; loading: boolean } {
  const act = useLive(listActivity, [])
  const items = useLive(listItems, [])
  const ch = useAsync(getChapters, [])
  const counts: Record<number, number> = {}
  ch.data?.forEach((c) => { counts[c.id] = c.verses_count })
  if (!act.data || !items.data) return { stats: null, loading: true }
  return { stats: computeStats(act.data, items.data, counts), loading: false }
}
