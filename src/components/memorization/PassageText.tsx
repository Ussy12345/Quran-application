import { ErrorState, Spinner } from "@/components/shared/states"
import AyahMarker from "@/components/quran/AyahMarker"
import QuranText from "@/components/quran/QuranText"
import { useAsync } from "@/hooks/useAsync"
import { getVersesByChapter } from "@/services/quran/api"
import type { Passage, Verse } from "@/types/quran"

export function usePassageVerses(p: Passage, enabled = true) {
  return useAsync<Verse[]>(async () => {
    if (!enabled) return []
    const all = await getVersesByChapter(p.surah)
    return all.filter((v) => v.verse_number >= p.from && v.verse_number <= p.to)
  }, [p.surah, p.from, p.to, enabled])
}

export default function PassageText({ verses, hidden, loading, error, reload, current }: {
  verses: Verse[] | undefined; hidden?: boolean; loading?: boolean; error?: string | null; reload?: () => void; current?: number | null
}) {
  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!verses?.length) return null
  return (
    <div className={`space-y-3 rounded-2xl border border-border bg-card p-4 transition-[filter] ${hidden ? "select-none blur-md" : ""}`} aria-hidden={hidden}>
      {verses.map((v) => (
        <p key={v.id} lang="ar" dir="rtl" className={`quran-text rounded-lg px-1 ${current === v.verse_number ? "bg-gold/25" : ""}`} style={{ fontSize: "calc(1.8rem * var(--quran-scale, 1))" }}>
          <QuranText text={v.text_uthmani} /><AyahMarker n={v.verse_number} />
        </p>
      ))}
    </div>
  )
}
