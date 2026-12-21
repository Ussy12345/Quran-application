// Quran content integrity check. Run:  npm run verify:quran
// Optional independent comparison:  TANZIL_PATH=/path/to/quran-uthmani.txt npm run verify:quran
// Checks the CONFIGURED provider (VITE_QURAN_API_BASE, default Quran.com v4) for structure and, when a Tanzil file
// is supplied, compares every Ayah's text with that independent copy. It never modifies or generates text.
import { readFileSync, existsSync } from "node:fs"

const BASE = (process.env.VITE_QURAN_API_BASE || "https://api.quran.com/api/v4").replace(/\/$/, "")
const problems = []
const note = (m) => problems.push(m)

async function get(path, params = {}) {
  const u = new URL(BASE + path)
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, String(v)))
  const r = await fetch(u)
  if (!r.ok) throw new Error(`${r.status} for ${u}`)
  return r.json()
}

async function allVerses(chapter) {
  const out = []
  for (let page = 1; ; ) {
    const j = await get(`/verses/by_chapter/${chapter}`, { fields: "text_uthmani", per_page: 50, page })
    out.push(...j.verses)
    if (!j.pagination?.next_page) break
    page = j.pagination.next_page
  }
  return out
}

const strip = (s) => s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/g, "")

try {
  const { chapters } = await get("/chapters")
  if (chapters.length !== 114) note(`Expected 114 Surahs, got ${chapters.length}`)
  const declared = chapters.reduce((s, c) => s + c.verses_count, 0)
  if (declared !== 6236) note(`Declared verse total is ${declared}, expected 6236`)

  const tanzil = new Map()
  if (process.env.TANZIL_PATH) {
    if (!existsSync(process.env.TANZIL_PATH)) throw new Error("TANZIL_PATH does not exist")
    for (const line of readFileSync(process.env.TANZIL_PATH, "utf8").split("\n")) {
      const [s, a, ...t] = line.split("|")
      if (/^\d+$/.test(s) && /^\d+$/.test(a)) tanzil.set(`${s}:${a}`, t.join("|").trim())
    }
    if (tanzil.size !== 6236) note(`Tanzil file has ${tanzil.size} Ayahs, expected 6236`)
  }

  let total = 0, diff = 0
  const pages = new Set(), juzs = new Set(), keys = new Set()
  for (const c of chapters) {
    const verses = await allVerses(c.id)
    if (verses.length !== c.verses_count) note(`Surah ${c.id}: ${verses.length} verses fetched, ${c.verses_count} declared`)
    verses.forEach((v, i) => {
      total++
      if (v.verse_number !== i + 1) note(`Surah ${c.id}: gap or order problem at index ${i + 1}`)
      if (keys.has(v.verse_key)) note(`Duplicate ${v.verse_key}`)
      keys.add(v.verse_key)
      if (!v.text_uthmani?.trim()) note(`Empty text at ${v.verse_key}`)
      if (v.page_number < 1 || v.page_number > 604) note(`Page out of range at ${v.verse_key}`)
      pages.add(v.page_number); juzs.add(v.juz_number)
      if (tanzil.size) {
        const t = tanzil.get(v.verse_key)
        if (!t) note(`Missing in Tanzil: ${v.verse_key}`)
        else if (strip(t) !== strip(v.text_uthmani)) { diff++; if (diff <= 20) note(`Letters differ from Tanzil at ${v.verse_key}`) }
      }
    })
    process.stdout.write(`\rSurah ${c.id}/114`)
  }
  console.log()
  if (total !== 6236) note(`Fetched ${total} verses, expected 6236`)
  if (pages.size !== 604) note(`Pages covered: ${pages.size}, expected 604`)
  if (juzs.size !== 30) note(`Juz covered: ${juzs.size}, expected 30`)
  if (tanzil.size) console.log(`Compared with Tanzil: ${diff} Ayah(s) differ in letters (diacritics ignored).`)
} catch (e) {
  console.error("Could not complete the check:", e.message)
  process.exit(2)
}

if (problems.length) {
  console.error("PROBLEMS FOUND:\n- " + problems.join("\n- "))
  process.exit(1)
}
console.log("OK: 114 Surahs, 6236 Ayahs, 604 pages, 30 Juz, no gaps or duplicates.")
