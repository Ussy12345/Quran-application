import { Link } from "react-router-dom"
import PageHeader from "@/components/shared/PageHeader"
import { EmptyState, Notice } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/hooks/useAsync"
import { useLive } from "@/hooks/useLive"
import { getChapters } from "@/services/quran/api"
import { listItems } from "@/services/offline/repo"
import { stateOf } from "@/utils/revision"

export default function Revision() {
  const items = useLive(listItems, [])
  const chapters = useAsync(getChapters, [])
  const name = (id: number) => chapters.data?.find((c) => c.id === id)?.name_simple ?? `Surah ${id}`
  const confirmed = (items.data ?? []).filter((i) => i.confirmed_at)
  const due = confirmed.filter((i) => ["due", "needs_practice"].includes(stateOf(i)))
  const upcoming = confirmed.filter((i) => !due.includes(i)).sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""))
  const link = (i: { surah: number; from_ayah: number; to_ayah: number }) => `/hifz/exam?surah=${i.surah}&from=${i.from_ayah}&to=${i.to_ayah}`
  return (
    <>
      <PageHeader title="Revision schedule" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <Notice>Intervals adapt to how you rate each revision. A schedule helps retention but cannot guarantee it.</Notice>
        {confirmed.length === 0 && <EmptyState title="Nothing to revise yet" body="Confirm a memorized passage and it will appear here." action={<Button asChild><Link to="/hifz/practice">Start memorizing</Link></Button>} />}
        {due.length > 0 && (
          <section>
            <h2 className="mb-2 font-medium">Due now ({due.length})</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {due.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1"><p className="font-medium">{name(i.surah)} · {i.from_ayah}–{i.to_ayah}</p><p className="text-xs text-muted-foreground">{stateOf(i) === "needs_practice" ? "Needs more practice" : "Revision due"}</p></div>
                  <Button asChild size="sm"><Link to={link(i)}>Revise</Link></Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {upcoming.length > 0 && (
          <section>
            <h2 className="mb-2 font-medium">Upcoming</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {upcoming.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1"><p className="font-medium">{name(i.surah)} · {i.from_ayah}–{i.to_ayah}</p><p className="text-xs text-muted-foreground">{i.due_at ? new Date(i.due_at).toLocaleDateString() : ""} · every {i.interval_days} day(s)</p></div>
                  <Button asChild size="sm" variant="outline"><Link to={link(i)}>Revise early</Link></Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
