import { Link } from "react-router-dom"
import { Plus } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { EmptyState, Spinner } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAsync } from "@/hooks/useAsync"
import { useLive } from "@/hooks/useLive"
import { getChapters } from "@/services/quran/api"
import { listItems, removeItem } from "@/services/offline/repo"
import { ayahCount, stateOf, type RevisionState } from "@/utils/revision"
import { usePrefs } from "@/app/prefs"

const LABEL: Record<RevisionState, string> = {
  new: "Learning", recent: "Recently memorized", due: "Revision due", needs_practice: "Needs more practice", retained: "Confidently retained",
}

export default function HifzDashboard() {
  const { t } = usePrefs()
  const items = useLive(listItems, [])
  const chapters = useAsync(getChapters, [])
  const name = (id: number) => chapters.data?.find((c) => c.id === id)?.name_simple ?? `Surah ${id}`
  const list = items.data ?? []
  const due = list.filter((i) => ["due", "needs_practice"].includes(stateOf(i)))
  const total = list.filter((i) => i.confirmed_at).reduce((s, i) => s + ayahCount(i), 0)

  return (
    <>
      <PageHeader title={t("hifz")} back={false} right={<Link aria-label="Add passage" to="/hifz/practice" className="grid size-9 place-items-center rounded-full hover:bg-white/10"><Plus className="size-5" /></Link>} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {items.loading && <Spinner />}
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4"><p className="text-xs text-muted-foreground">Ayahs memorized</p><p className="text-3xl font-semibold">{total}</p></Card>
          <Card className="p-4"><p className="text-xs text-muted-foreground">Revision due</p><p className="text-3xl font-semibold">{due.length}</p></Card>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button asChild><Link to="/hifz/practice">Practise</Link></Button>
          <Button asChild variant="outline"><Link to="/hifz/revision">Revision</Link></Button>
          <Button asChild variant="outline"><Link to="/hifz/exam">Exam</Link></Button>
        </div>
        {!items.loading && list.length === 0 && (
          <EmptyState title="No passages yet" body="Add a passage you are working on. It only counts as memorized after you confirm it." action={<Button asChild><Link to="/hifz/practice">Start memorizing</Link></Button>} />
        )}
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {list.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{name(i.surah)} · {i.from_ayah}–{i.to_ayah}</p>
                <p className="text-xs text-muted-foreground">{LABEL[stateOf(i)]}{i.due_at && i.confirmed_at ? ` · next ${new Date(i.due_at).toLocaleDateString()}` : ""}</p>
              </div>
              <Button size="sm" variant="outline" asChild><Link to={`/hifz/practice?surah=${i.surah}&from=${i.from_ayah}&to=${i.to_ayah}`}>Open</Link></Button>
              <Button size="sm" variant="ghost" onClick={() => { if (confirm("Remove this passage and its revision history?")) void removeItem(i.id) }}>Remove</Button>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
