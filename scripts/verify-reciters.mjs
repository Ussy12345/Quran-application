// Checks that every reciter's audio is reachable.   Run: npm run verify:reciters
import { readFileSync } from "node:fs"

const BASE = (process.env.VITE_EVERYAYAH_BASE || "https://everyayah.com/data").replace(/\/$/, "")
const src = readFileSync(new URL("../src/services/audio/reciters.ts", import.meta.url), "utf8")
const list = [...src.matchAll(/label: "([^"]+)".*?folder: "([^"]+)"/g)].map((m) => ({ label: m[1], folder: m[2] }))
if (list.length === 0) { console.error("Could not read the reciter list."); process.exit(2) }

let bad = 0
for (const r of list) {
  const url = `${BASE}/${r.folder}/001001.mp3`
  try {
    const res = await fetch(url, { headers: { Range: "bytes=0-0" } })
    const ok = res.status === 200 || res.status === 206
    if (!ok) bad++
    console.log(`${ok ? "OK  " : "FAIL"} ${res.status}  ${r.label}  (${r.folder})`)
  } catch (e) {
    bad++
    console.log(`FAIL ---  ${r.label}  (${r.folder}): ${e.message}`)
  }
}
console.log(bad ? `\n${bad} of ${list.length} reciters are NOT reachable. Send me this output.` : `\nAll ${list.length} reciters are reachable.`)
process.exit(bad ? 1 : 0)
