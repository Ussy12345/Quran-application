import { useCallback, useEffect, useState } from "react"

const EVT = "qh-tajweed"
export type TajweedScope = "reader" | "test"
const KEY: Record<TajweedScope, string> = { reader: "qh-tajweed", test: "qh-tajweed-test" }
const DEFAULT_ON: Record<TajweedScope, boolean> = { reader: false, test: true }

export function getTajweed(scope: TajweedScope = "reader"): boolean {
  const v = localStorage.getItem(KEY[scope])
  return v === null ? DEFAULT_ON[scope] : v === "1"
}

/** Whether Tajweed colours are shown. The Mushaf reader and the Hifz test remember their own choice. */
export function useTajweed(scope: TajweedScope = "reader") {
  const [on, setOn] = useState(() => getTajweed(scope))
  useEffect(() => {
    const f = () => setOn(getTajweed(scope))
    window.addEventListener(EVT, f)
    window.addEventListener("storage", f)
    return () => { window.removeEventListener(EVT, f); window.removeEventListener("storage", f) }
  }, [scope])
  const set = useCallback((v: boolean) => { localStorage.setItem(KEY[scope], v ? "1" : "0"); window.dispatchEvent(new Event(EVT)) }, [scope])
  return { tajweed: on, setTajweed: set }
}
