import { NavLink, Outlet } from "react-router-dom"
import { Moon, Sun } from "lucide-react"
import { mainNav } from "@/app/nav"
import { usePrefs } from "@/app/prefs"
import Logo from "@/components/shared/Logo"
import MiniPlayer from "./MiniPlayer"

export default function AppShell() {
  const { prefs, toggleTheme, t } = usePrefs()
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col bg-brand text-ivory">
        <div className="flex items-center gap-3 px-6 py-8">
          <Logo size={40} />
          <div>
            <p className="text-lg font-semibold leading-tight">{t("appName")}</p>
            <p className="text-xs text-gold">{t("tagline")}</p>
          </div>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-1 px-3">
          {mainNav.map(({ to, key, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${isActive ? "bg-gold font-medium text-brand" : "hover:bg-white/10"}`}>
              <Icon className="size-5" /> {t(key)}
            </NavLink>
          ))}
        </nav>
        <button onClick={toggleTheme} className="m-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-white/10">
          {prefs.theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
          {prefs.theme === "dark" ? t("light") : t("dark")}
        </button>
      </aside>

      <main className="min-w-0 flex-1 pb-28 md:pb-10">
        <Outlet />
      </main>

      <MiniPlayer />

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {mainNav.map(({ to, key, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-xs ${isActive ? "font-medium text-primary" : "text-muted-foreground"}`}>
            <Icon className="size-5" /> {t(key)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
