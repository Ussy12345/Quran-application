import { useCallback, useEffect, useState } from "react"

const KEY = "qh-hide-signs"
const EVT = "qh-hide-signs"
export const getHideSigns = (): boolean => localStorage.getItem(KEY) === "1"

/** Whether the small silent-letter / tanween signs are hidden. Off by default: they are part of the Mushaf. */
export function useSigns() {
  const [hide, setHide] = useState(getHideSigns)
  useEffect(() => {
    const f = () => setHide(getHideSigns())
    window.addEventListener(EVT, f)
    window.addEventListener("storage", f)
    return () => { window.removeEventListener(EVT, f); window.removeEventListener("storage", f) }
  }, [])
  const set = useCallback((v: boolean) => { localStorage.setItem(KEY, v ? "1" : "0"); window.dispatchEvent(new Event(EVT)) }, [])
  return { hideSigns: hide, setHideSigns: set }
}
