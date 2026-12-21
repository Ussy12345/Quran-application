import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { DEFAULT_PREFS, getPrefs, setPrefs, subscribeData } from "@/services/offline/repo"
import { translate, type Key, type Lang } from "@/i18n"
import type { Prefs } from "@/types/db"

interface PrefsApi {
  prefs: Prefs
  update: (p: Partial<Prefs>) => Promise<void>
  t: (k: Key) => string
  lang: Lang
  dir: "ltr" | "rtl"
  toggleTheme: () => void
}

const Ctx = createContext<PrefsApi | null>(null)

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setLocal] = useState<Prefs>(() => {
    const t = localStorage.getItem("qh-theme")
    const theme: Prefs["theme"] = t === "dark" || t === "light" ? t : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    const lang: Prefs["lang"] = localStorage.getItem("qh-lang") === "ar" ? "ar" : "en"
    return { ...DEFAULT_PREFS, theme, lang }
  })

  useEffect(() => {
    let live = true
    const load = () => getPrefs().then((p) => live && setLocal(p)).catch(() => undefined)
    void load()
    const off = subscribeData(() => void load())
    return () => { live = false; off() }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle("dark", prefs.theme === "dark")
    document.documentElement.lang = prefs.lang
    document.documentElement.dir = prefs.lang === "ar" ? "rtl" : "ltr"
    localStorage.setItem("qh-theme", prefs.theme)
    localStorage.setItem("qh-lang", prefs.lang)
    document.documentElement.style.setProperty("--quran-scale", String(prefs.arabic_font_scale))
  }, [prefs])

  const update = useCallback(async (p: Partial<Prefs>) => {
    setLocal((x) => ({ ...x, ...p }))
    await setPrefs(p)
  }, [])

  const api = useMemo<PrefsApi>(() => ({
    prefs,
    update,
    t: (k) => translate(prefs.lang, k),
    lang: prefs.lang,
    dir: prefs.lang === "ar" ? "rtl" : "ltr",
    toggleTheme: () => void update({ theme: prefs.theme === "dark" ? "light" : "dark" }),
  }), [prefs, update])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs(): PrefsApi {
  const c = useContext(Ctx)
  if (!c) throw new Error("usePrefs must be used inside PrefsProvider")
  return c
}
