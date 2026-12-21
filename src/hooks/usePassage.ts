import { useCallback, useState } from "react"
import { useSearchParams } from "react-router-dom"
import type { Passage } from "@/types/quran"

export function usePassage(): { passage: Passage; error: string | null; set: (p: Passage, e: string | null) => void } {
  const [sp] = useSearchParams()
  const num = (k: string, d: number) => { const n = Number(sp.get(k)); return Number.isInteger(n) && n > 0 ? n : d }
  const [passage, setPassage] = useState<Passage>({ surah: Math.min(114, num("surah", 1)), from: num("from", 1), to: num("to", num("from", 1)) })
  const [error, setError] = useState<string | null>(null)
  const set = useCallback((p: Passage, e: string | null) => { setPassage(p); setError(e) }, [])
  return { passage, error, set }
}
