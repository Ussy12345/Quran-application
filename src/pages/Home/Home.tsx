import { Link } from "react-router-dom"
import { BookOpen, Calendar, Mic, Target } from "lucide-react"
import { useAuth } from "@/app/AuthProvider"
import { usePrefs } from "@/app/prefs"
import { FirstRunGate } from "@/components/shared/Guards"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { EmptyState } from "@/components/shared/states"
import { useLive } from "@/hooks/useLive"
import { useAsync } from "@/hooks/useAsync"
import { useStats } from "@/hooks/useStats"
import { getChapters } from "@/services/quran/api"
import { getGoals, getPosition, listActivity } from "@/services/offline/repo"
import { TOTAL_AYAHS } from "@/utils/quran"

function HomeInner() {
  const { t, prefs } = usePrefs()
  const { user } = useAuth()
  const pos = useLive(getPosition, [])
  const goals = useLive(getGoals, [])
  const act = useLive(listActivity, [])
  const { stats } = useStats()
  const chapters = useAsync(getChapters, [])
  const name = (user?.user_metadata?.display_name as string | undefined)?.split(" ")[0]
  const surahName = pos.data ? chapters.data?.find((c) => c.id === pos.data!.surah)?.name_simple ?? `Surah ${pos.data.surah}` : ""
  const pct = stats ? (stats.ayahsMemorized / TOTAL_AYAHS) * 100 : 0

  return (
    <div>
      <header className="bg-brand px-5 pb-16 pt-[calc(1.5rem+env(safe-area-inset-top))] text-ivory">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm text-ivory/80">{t("greeting")},</p>
          <h1 className="text-2xl font-semibold">{name ?? (user ? "" : "Welcome")}</h1>
        </div>
      </header>
      <div className="mx-auto -mt-10 max-w-3xl space-y-4 px-4">
        <Card className="p-4">
          {pos.data ? (
            <Link to={pos.data.mode === "mushaf" ? `/quran/mushaf/${pos.data.page}` : `/quran/surah/${pos.data.surah}?ayah=${pos.data.ayah}`} className="flex items-center gap-4">
              <span className="grid size-12 place-items-center rounded-xl bg-brand text-gold"><BookOpen /></span>
              <span className="flex-1"><span className="block font-semibold">{t("continueReading")}</span><span className="text-sm text-muted-foreground">Page {pos.data.page} · {surahName}</span></span>
            </Link>
          ) : (
            <div className="flex items-center gap-4">
              <span className="grid size-12 place-items-center rounded-xl bg-brand text-gold"><BookOpen /></span>
              <span className="flex-1"><span className="block font-semibold">Start reading</span><span className="text-sm text-muted-foreground">Open the Mushaf at page 1 or choose a Surah.</span></span>
              <Button asChild size="sm"><Link to="/quran/mushaf/1">Open</Link></Button>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <Target className="mb-2 size-5 text-gold" />
            <p className="text-sm font-medium">{t("dailyHifzTarget")}</p>
            <p className="text-xs text-muted-foreground">{stats?.ayahsMemorizedToday ?? 0} / {goals.data?.daily_hifz_ayahs ?? 5} Ayahs today</p>
            <Progress className="mt-2" value={stats && goals.data ? (stats.ayahsMemorizedToday / goals.data.daily_hifz_ayahs) * 100 : 0} />
          </Card>
          <Link to="/hifz/revision"><Card className="h-full p-4">
            <Calendar className="mb-2 size-5 text-gold" />
            <p className="text-sm font-medium">{t("revisionDue")}</p>
            <p className="text-xs text-muted-foreground">{stats?.revisionDue ?? 0} item(s)</p>
          </Card></Link>
        </div>

        <Card className="p-4">
          <div className="flex items-center justify-between text-sm"><span className="font-medium">Daily reading</span><span className="text-muted-foreground">{stats?.pagesReadToday ?? 0} / {goals.data?.daily_pages ?? 1} pages</span></div>
          <Progress className="mt-2" value={stats && goals.data ? (stats.pagesReadToday / goals.data.daily_pages) * 100 : 0} />
        </Card>

        <Button asChild size="lg" className="w-full"><Link to="/recite"><Mic /> {t("startRecitation")}</Link></Button>

        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">{t("yourProgress")}</h2><Link to="/progress" className="text-sm text-primary">{t("viewAll")}</Link></div>
          <div className="flex items-center gap-4">
            <div className="grid size-14 place-items-center rounded-full border-[3px] border-gold text-sm font-semibold">{pct < 1 && pct > 0 ? "<1" : Math.round(pct)}%</div>
            <div className="text-sm"><p className="font-medium">Ayahs memorized</p><p className="text-muted-foreground">{stats?.ayahsMemorized ?? 0} / {TOTAL_AYAHS}</p></div>
          </div>
        </Card>

        <p className="px-1 text-xs text-muted-foreground">Reciter: {prefs.reciter_name}</p>

        <Card className="p-4">
          <h2 className="mb-2 font-semibold">Recent activity</h2>
          {act.data && act.data.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {act.data.slice(0, 5).map((a) => (
                <li key={a.id} className="flex justify-between"><span>{{ read: `Read page ${a.page}`, revision: "Revised a passage", recitation: "Recited a passage", hifz: "Worked on Hifz" }[a.type]}</span><span className="text-muted-foreground">{new Date(a.at).toLocaleDateString()}</span></li>
              ))}
            </ul>
          ) : <EmptyState title="No activity yet" body="Your reading, Hifz and recitation sessions will appear here." />}
        </Card>
      </div>
    </div>
  )
}

export default function Home() {
  return <FirstRunGate><HomeInner /></FirstRunGate>
}
