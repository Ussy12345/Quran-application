import { useEffect } from "react"
import { addActivity } from "@/services/offline/repo"

/** Counts a Mushaf page as read after the person has stayed on it for a few seconds. */
export function useReadTracker(page: number | null, surah?: number, dwellMs = 6000) {
  useEffect(() => {
    if (!page) return
    const t = setTimeout(() => void addActivity({ type: "read", page, surah }), dwellMs)
    return () => clearTimeout(t)
  }, [page, surah, dwellMs])
}
