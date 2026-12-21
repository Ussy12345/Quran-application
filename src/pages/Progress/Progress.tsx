import { Link } from "react-router-dom"
import PageHeader from "@/components/shared/PageHeader"
import { Notice, Spinner } from "@/components/shared/states"
import { Card } from "@/components/ui/card"
import { useStats } from "@/hooks/useStats"
import { useLive } from "@/hooks/useLive"
import { listRecitations } from "@/services/offline/repo"

export default function ProgressPage() {
  const { stats, loading } = useStats()
  const recs = useLive(listRecitations, [])
  if (loading || !stats) return <><PageHeader title="My progress" /><Spinner /></>
  const max = Math.max(1, ...stats.week.map((w) => w.count))
  const cells: [string, number][] = [
    ["Pages read", stats.pagesRead], ["Surahs memorized", stats.surahsMemorized],
    ["Ayahs memorized", stats.ayahsMemorized], ["Day streak", stats.streak],
    ["Reading sessions", stats.readingSessions], ["Revision sessions", stats.revisionSessions],
    ["Recitation sessions", stats.recitationSessions], ["Revision due", stats.revisionDue],
  ]
  return (
    <>
      <PageHeader title="My progress" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {cells.map(([label, n]) => <Card key={label} className="p-4 text-center"><p className="text-3xl font-semibold">{n}</p><p className="text-xs text-muted-foreground">{label}</p></Card>)}
        </div>
        <Card className="p-4">
          <h2 className="mb-3 font-semibold">This week</h2>
          <div className="flex h-32 items-end gap-2" role="img" aria-label="Activity per day this week">
            {stats.week.map((w) => (
              <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t bg-primary" style={{ height: `${(w.count / max) * 100}%`, minHeight: w.count ? 4 : 0 }} title={`${w.count} activities`} />
                <span className="text-xs text-muted-foreground">{w.label}</span>
              </div>
            ))}
          </div>
          {stats.week.every((w) => w.count === 0) && <p className="mt-2 text-sm text-muted-foreground">No activity this week yet.</p>}
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-semibold">AI recitation assessments</h2>
          {recs.data && recs.data.length > 0 ? (
            <ul className="divide-y divide-border text-sm">
              {recs.data.slice(0, 8).map((r) => (
                <li key={r.id}><Link to={`/recite/results/${r.id}`} className="flex justify-between py-2"><span>Surah {r.surah} · {r.from}–{r.to}</span><span className="text-muted-foreground">{r.result.findings.length} possible issue(s) · {new Date(r.at).toLocaleDateString()}</span></Link></li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No assessments yet.</p>}
        </Card>
        <Notice>AI assessment results are practice aids. They are shown separately from your memorization counts, which only change when you confirm a passage yourself.</Notice>
      </div>
    </>
  )
}
