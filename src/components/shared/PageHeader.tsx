import type { ReactNode } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { usePrefs } from "@/app/prefs"

export default function PageHeader({
  title, subtitle, right, back = true,
}: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; back?: boolean }) {
  const nav = useNavigate()
  const { dir } = usePrefs()
  return (
    <header className="sticky top-0 z-30 bg-brand pt-[env(safe-area-inset-top)] text-ivory">
      <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
        {back ? (
          <button aria-label="Back" onClick={() => nav(-1)} className="grid size-9 place-items-center rounded-full hover:bg-white/10">
            <ArrowLeft className={`size-5 ${dir === "rtl" ? "rtl-flip" : ""}`} />
          </button>
        ) : <span className="size-9" />}
        <div className="min-w-0 flex-1 text-center">
          <h1 className="truncate text-base font-semibold leading-tight">{title}</h1>
          {subtitle && <p className="truncate text-xs text-ivory/70">{subtitle}</p>}
        </div>
        <div className="flex min-w-9 items-center justify-end gap-1">{right}</div>
      </div>
    </header>
  )
}
