import { useCallback, useEffect, useRef, useState } from "react"
import { subscribeData } from "@/services/offline/repo"

/** Runs an async reader against local data and re-runs whenever local data changes. */
export function useLive<T>(reader: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; loading: boolean; error: string | null; reload: () => void } {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const readerRef = useRef(reader)
  readerRef.current = reader

  const run = useCallback(() => {
    readerRef.current()
      .then((d) => { setData(d); setError(null) })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Something went wrong"))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    setLoading(true)
    run()
    return subscribeData(run)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps])

  return { data, loading, error, reload: run }
}
