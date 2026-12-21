import { useCallback, useEffect, useState } from "react"
import type { Script } from "@/services/quran/api"

const KEY = "qh-script"
const EVT = "qh-script"

export function getScript(): Script {
  return localStorage.getItem(KEY) === "indopak" ? "indopak" : "madinah"
}

/** Which Quran script to show: "madinah" (default) or "indopak". Kept per device. */
export function useScript() {
  const [script, set] = useState<Script>(getScript)
  useEffect(() => {
    const f = () => set(getScript())
    window.addEventListener(EVT, f)
    window.addEventListener("storage", f)
    return () => { window.removeEventListener(EVT, f); window.removeEventListener("storage", f) }
  }, [])
  const setScript = useCallback((s: Script) => {
    localStorage.setItem(KEY, s)
    window.dispatchEvent(new Event(EVT))
  }, [])
  return { script, setScript }
}
