import { useMemo, useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Bookmark, Search, Trash2 } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { EmptyState, ErrorState, Spinner } from "@/components/shared/states"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAsync } from "@/hooks/useAsync"
import { useLive } from "@/hooks/useLive"
import { getChapters, getJuzs, getVerseByKey } from "@/services/quran/api"
import { getPosition, listBookmarks, removeBookmark } from "@/services/offline/repo"
import { usePrefs } from "@/app/prefs"
import { clampPage, parseVerseKey } from "@/utils/quran"
import type { Chapter } from "@/types/quran"

type Tab = "surah" | "juz" | "goto" | "bookmarks"

export default function SurahDirectory() {
  const { t } = usePrefs()
  const [tab, setTab] = useState<Tab>("surah")
  const [q, setQ] = useState("")
  const { data: chapters, loading, error, reload } = useAsync(getChapters, [])
  const pos = useLive(getPosition, [])

  const filtered = useMemo(() => {
    if (!chapters) return []
    const s = q.trim().toLowerCase()
    if (!s) return chapters
    return chapters.filter((c) => String(c.id) === s || c.name_simple.toLowerCase().includes(s) || (c.translated_name?.name ?? "").toLowerCase().includes(s) || c.name_arabic.includes(q.trim()))
  }, [chapters, q])

  const tabs: [Tab, string][] = [["surah", t("surahs")], ["juz", t("juz")], ["goto", "Go to"], ["bookmarks", t("bookmarks")]]
  return (
    <>
      <PageHeader title={t("quran")} back={false} right={<Link to="/quran/reciters" className="px-2 text-xs text-gold">{t("reciters")}</Link>} />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {pos.data && (
          <Card className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">{t("continueReading")}</p>
              <p className="font-medium">Page {pos.data.page} · Surah {pos.data.surah}:{pos.data.ayah}</p>
            </div>
            <Button asChild size="sm">
              <Link to={pos.data.mode === "mushaf" ? `/quran/mushaf/${pos.data.page}` : `/quran/surah/${pos.data.surah}?ayah=${pos.data.ayah}`}>Continue</Link>
            </Button>
          </Card>
        )}
        <div role="tablist" className="grid grid-cols-4 rounded-xl bg-secondary p-1 text-sm">
          {tabs.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`rounded-lg py-2 ${tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground"}`}>{label}</button>
          ))}
        </div>

        {tab === "surah" && (
          <>
            <div className="relative">
              <Search className="absolute start-3 top-3.5 size-4 text-muted-foreground" />
              <Input className="ps-9" placeholder="Search Surah by name or number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Surah" />
            </div>
            {loading && <Spinner />}
            {error && <ErrorState message={error} onRetry={reload} />}
            {!loading && !error && filtered.length === 0 && <EmptyState title="No Surah matches your search" />}
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {filtered.map((c) => <SurahRow key={c.id} c={c} />)}
            </ul>
          </>
        )}
        {tab === "juz" && <JuzTab />}
        {tab === "goto" && <GoTo chapters={chapters ?? []} />}
        {tab === "bookmarks" && <BookmarksTab chapters={chapters ?? []} />}
      </div>
    </>
  )
}

function SurahRow({ c }: { c: Chapter }) {
  return (
    <li>
      <Link to={`/quran/mushaf/${c.pages[0]}`} className="flex items-center gap-4 px-4 py-3 hover:bg-secondary">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-sm text-gold">{c.id}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{c.name_simple}</span>
          <span className="block truncate text-xs text-muted-foreground">{c.translated_name?.name} · {c.verses_count} Ayahs · {c.revelation_place}</span>
        </span>
        <span className="font-arabic text-xl" lang="ar">{c.name_arabic}</span>
      </Link>
    </li>
  )
}

function JuzTab() {
  const { data, loading, error, reload } = useAsync(getJuzs, [])
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {(data ?? []).map((j) => {
        const first = Object.entries(j.verse_mapping)[0]
        return (
          <li key={j.juz_number}>
            <Link to={`/quran/juz/${j.juz_number}`} className="block rounded-2xl border border-border bg-card p-4 hover:bg-secondary">
              <p className="font-medium">Juz {j.juz_number}</p>
              <p className="text-xs text-muted-foreground">Starts at {first ? `${first[0]}:${first[1].split("-")[0]}` : "–"}</p>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function GoTo({ chapters }: { chapters: Chapter[] }) {
  const nav = useNavigate()
  const [page, setPage] = useState("")
  const [key, setKey] = useState("")
  const [err, setErr] = useState<string | null>(null)
  function goPage(e: FormEvent) {
    e.preventDefault()
    const n = Number(page)
    if (!Number.isInteger(n) || n < 1 || n > 604) return setErr("Enter a page from 1 to 604.")
    nav(`/quran/mushaf/${clampPage(n)}`)
  }
  function goAyah(e: FormEvent) {
    e.preventDefault()
    const k = parseVerseKey(key.trim())
    const c = k && chapters.find((x) => x.id === k.surah)
    if (!k || !c || k.ayah < 1 || k.ayah > c.verses_count) return setErr("Enter an Ayah like 2:255 that exists.")
    getVerseByKey(`${k.surah}:${k.ayah}`).then((v) => nav(`/quran/mushaf/${v.page_number}`)).catch(() => nav(`/quran/surah/${k.surah}?ayah=${k.ayah}`))
  }
  return (
    <div className="space-y-4">
      <form onSubmit={goPage} className="flex gap-2"><Input inputMode="numeric" placeholder="Page (1–604)" value={page} onChange={(e) => { setPage(e.target.value); setErr(null) }} aria-label="Page number" /><Button type="submit">Open page</Button></form>
      <form onSubmit={goAyah} className="flex gap-2"><Input placeholder="Surah:Ayah, e.g. 2:255" value={key} onChange={(e) => { setKey(e.target.value); setErr(null) }} aria-label="Surah and Ayah" /><Button type="submit">Open Ayah</Button></form>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    </div>
  )
}

function BookmarksTab({ chapters }: { chapters: Chapter[] }) {
  const { data } = useLive(listBookmarks, [])
  if (!data?.length) return <EmptyState title="No bookmarks yet" body="Tap the bookmark icon on any Ayah to save it here." />
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {data.map((b) => (
        <li key={b.id} className="flex items-center gap-3 px-4 py-3">
          <Bookmark className="size-4 text-gold" />
          <Link className="flex-1" to={b.page ? `/quran/mushaf/${b.page}` : `/quran/surah/${b.surah}?ayah=${b.ayah}`}>
            <span className="font-medium">{chapters.find((c) => c.id === b.surah)?.name_simple ?? `Surah ${b.surah}`}</span>
            <span className="text-sm text-muted-foreground"> · {b.surah}:{b.ayah}</span>
          </Link>
          <button aria-label="Remove bookmark" onClick={() => void removeBookmark(b.id)} className="p-2 text-muted-foreground"><Trash2 className="size-4" /></button>
        </li>
      ))}
    </ul>
  )
}
