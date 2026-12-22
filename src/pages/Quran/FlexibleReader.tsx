import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Bookmark, BookmarkCheck, Brain, LayoutGrid, Mic, Play, Share2 } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { ErrorState, Spinner, Notice } from "@/components/shared/states"
import AudioControls from "@/components/audio/AudioControls"
import { useAudio } from "@/components/audio/AudioProvider"
import AyahMarker from "@/components/quran/AyahMarker"
import QuranText from "@/components/quran/QuranText"
import { Select } from "@/components/ui/select"
import { useAsync } from "@/hooks/useAsync"
import { useLive } from "@/hooks/useLive"
import { useReciter } from "@/hooks/useReciter"
import { useReadTracker } from "@/hooks/useReadTracker"
import { getBismillahText, getChapters, getTranslations, getVersesByChapter } from "@/services/quran/api"
import { listBookmarks, setPosition, toggleBookmark } from "@/services/offline/repo"
import { usePrefs } from "@/app/prefs"
import { useScript } from "@/hooks/useScript"
import type { Verse } from "@/types/quran"

const stripTags = (s: string) => s.replace(/<[^>]*>/g, "")

export default function FlexibleReader() {
  const { id } = useParams()
  const surah = Number(id)
  const [sp] = useSearchParams()
  const target = Number(sp.get("ayah")) || 1
  const nav = useNavigate()
  const { prefs, update } = usePrefs()
  const audio = useAudio()
  const { script } = useScript()
  const { selected } = useReciter()
  const valid = Number.isInteger(surah) && surah >= 1 && surah <= 114

  const chapters = useAsync(getChapters, [])
  const chapter = chapters.data?.find((c) => c.id === surah)
  const translations = useAsync(() => (prefs.show_translation ? getTranslations() : Promise.resolve([])), [prefs.show_translation])
  const useTr = prefs.show_translation && prefs.translation_id
  const verses = useAsync(async () => {
    if (!valid) throw new Error("Surah must be between 1 and 114.")
    const tr = useTr ? prefs.translation_id : null
    try { return await getVersesByChapter(surah, tr, script) } catch (e) {
      if (script === "indopak") return getVersesByChapter(surah, tr, "madinah") // provider has no Indo-Pak text: fall back to Madinah
      throw e
    }
  }, [surah, useTr, prefs.translation_id, script])
  const bismillah = useAsync(() => (chapter?.bismillah_pre ? getBismillahText() : Promise.resolve("")), [chapter?.bismillah_pre])
  const bms = useLive(listBookmarks, [])
  const marked = useMemo(() => new Set((bms.data ?? []).map((b) => `${b.surah}:${b.ayah}`)), [bms.data])

  const [visible, setVisible] = useState<Verse | null>(null)
  const refs = useRef(new Map<number, HTMLElement>())

  useEffect(() => {
    if (!verses.data) return
    const el = refs.current.get(target)
    if (el && target > 1) el.scrollIntoView({ block: "start" })
  }, [verses.data, target])

  useEffect(() => {
    if (!verses.data) return
    const seen = new Map<number, number>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(Number((e.target as HTMLElement).dataset.n), e.isIntersecting ? e.boundingClientRect.top : Infinity)
      let best: number | null = null
      let bestTop = Infinity
      seen.forEach((top, n) => { if (top !== Infinity && top > -40 && top < bestTop) { best = n; bestTop = top } })
      if (best !== null) setVisible(verses.data!.find((v) => v.verse_number === best) ?? null)
    }, { threshold: [0, 1] })
    refs.current.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [verses.data])

  useEffect(() => {
    if (!visible) return
    const t = setTimeout(() => void setPosition({ surah, ayah: visible.verse_number, page: visible.page_number, mode: "flexible" }), 800)
    return () => clearTimeout(t)
  }, [visible, surah])
  useReadTracker(visible?.page_number ?? null, surah)

  useEffect(() => {
    if (!audio.playing || audio.surah !== surah || !audio.currentKey) return
    const n = Number(audio.currentKey.split(":")[1])
    refs.current.get(n)?.scrollIntoView({ block: "center", behavior: "smooth" })
  }, [audio.currentKey, audio.playing, audio.surah, surah])

  async function share(v: Verse) {
    const text = `${v.text_uthmani}\n\n— Quran ${v.verse_key}`
    try {
      if (navigator.share) await navigator.share({ text })
      else await navigator.clipboard.writeText(text)
    } catch { /* user cancelled */ }
  }

  if (!valid) return <ErrorState message="Surah must be between 1 and 114." />
  const firstPage = verses.data?.[0]?.page_number

  return (
    <>
      <PageHeader
        title={chapter?.name_simple ?? `Surah ${surah}`}
        subtitle={visible ? `Juz ${visible.juz_number} · Page ${visible.page_number}` : chapter?.translated_name?.name}
        right={firstPage ? <Link aria-label="Open Mushaf view" to={`/quran/mushaf/${visible?.page_number ?? firstPage}`} className="grid size-9 place-items-center rounded-full hover:bg-white/10"><LayoutGrid className="size-5" /></Link> : undefined}
      />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="flex gap-2">
          <Select aria-label="Choose Surah" value={surah} onChange={(e) => nav(`/quran/surah/${e.target.value}`)}>
            {(chapters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.id}. {c.name_simple}</option>)}
          </Select>
        </div>
        <details className="rounded-xl border border-border bg-card px-4 py-2 text-sm">
          <summary className="cursor-pointer py-1 font-medium">Reading options</summary>
          <div className="grid gap-3 py-3">
            <label>Arabic text size
              <input type="range" min={0.8} max={1.6} step={0.1} value={prefs.arabic_font_scale} onChange={(e) => void update({ arabic_font_scale: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.show_translation} onChange={(e) => void update({ show_translation: e.target.checked })} /> Show translation</label>
            {prefs.show_translation && (
              translations.error ? <p className="text-destructive">{translations.error}</p> :
              <Select aria-label="Translation" value={prefs.translation_id ?? ""} onChange={(e) => void update({ translation_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Choose a translation…</option>
                {(translations.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name} — {t.author_name}</option>)}
              </Select>
            )}
          </div>
        </details>
        <AudioControls surah={surah} />

        {verses.loading && <Spinner />}
        {verses.error && <ErrorState message={verses.error} onRetry={verses.reload} />}

        {bismillah.data && <p className="quran-text text-center" style={{ fontSize: "calc(1.8rem * var(--quran-scale, 1))" }} lang="ar">{bismillah.data}</p>}

        <div className="space-y-4">
          {(verses.data ?? []).map((v) => {
            const key = `${surah}:${v.verse_number}`
            const active = audio.currentKey === key
            const isMarked = marked.has(key)
            const tr = v.translations?.[0]?.text
            return (
              <article key={v.id} data-n={v.verse_number} ref={(el) => { if (el) refs.current.set(v.verse_number, el); else refs.current.delete(v.verse_number) }}
                className={`rounded-2xl border p-4 transition-colors ${active ? "border-gold bg-gold/15" : "border-border bg-card"}`}>
                <p className={`quran-text text-right ${script === "indopak" ? "script-indopak" : ""}`} style={{ fontSize: "calc(1.8rem * var(--quran-scale, 1))" }} lang="ar" dir="rtl">
                  <QuranText text={v.text_uthmani} /><AyahMarker n={v.verse_number} />
                </p>
                {tr && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{stripTags(tr)}</p>}
                <div className="mt-3 flex items-center gap-1 border-t border-border pt-2 text-muted-foreground">
                  <span className="me-auto text-xs">{key}</span>
                  <button aria-label={`Play Ayah ${key}`} className="p-2" disabled={!selected} onClick={() => selected?.id != null && void audio.play({ reciterId: selected.id, reciterLabel: selected.label, surah, from: v.verse_number })}><Play className="size-4" /></button>
                  <button aria-label={isMarked ? "Remove bookmark" : "Bookmark Ayah"} className="p-2" onClick={() => void toggleBookmark({ surah, ayah: v.verse_number, page: v.page_number })}>
                    {isMarked ? <BookmarkCheck className="size-4 text-gold" /> : <Bookmark className="size-4" />}
                  </button>
                  <Link aria-label="Memorize this Ayah" className="p-2" to={`/hifz/practice?surah=${surah}&from=${v.verse_number}&to=${v.verse_number}`}><Brain className="size-4" /></Link>
                  <Link aria-label="Recite this Ayah" className="p-2" to={`/recite?surah=${surah}&from=${v.verse_number}&to=${v.verse_number}`}><Mic className="size-4" /></Link>
                  <button aria-label="Share Ayah" className="p-2" onClick={() => void share(v)}><Share2 className="size-4" /></button>
                </div>
              </article>
            )
          })}
        </div>
        {verses.data && <Notice>Text: Uthmani script from the configured Quran content provider. See Settings → About for sources.</Notice>}
      </div>
    </>
  )
}
