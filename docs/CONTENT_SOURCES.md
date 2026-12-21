# Content sources and licences

| Content | Default source | Notes |
|---|---|---|
| Quran text (Uthmani, Hafs, 6236 Ayahs) | Quran.com public API v4 (`https://api.quran.com/api/v4`) | Same data family as the Quran Foundation platform (https://api-docs.quran.foundation/). For production and credentials use the Quran Foundation developer platform and read its terms on attribution, caching and offline use. |
| Independent verification | Tanzil (https://tanzil.net/docs/Text_License) | Text may be used unchanged with attribution. Used by `npm run verify:quran` and the AI service (`QURAN_TEXT_PATH`). |
| Page layout (604 pages, 15 lines) | `line_number` per word from the content API | Line breaks match the Madinah Mushaf. Glyph-exact rendering needs the Quran Complex (KFGQPC/QPC) page fonts or page images, which are licensed separately. The app uses the open-licence **Amiri Quran** font (OFL) via `@fontsource/amiri-quran`. |
| Audio | Verse-by-verse files listed by the provider (`/recitations/{id}/by_chapter/{n}`), hosted at `verses.quran.com` | Streamed; offline copies are saved on the user's own device only. Confirm the provider permits this use before launch. Reciter IDs are resolved by name at runtime, so a reciter the provider does not offer is shown as unavailable instead of guessed. |
| Translations | Provider's translation list (English only is listed) | Offered only as the provider licenses them. |

Rules the code follows: Quran text is shown exactly as received, "bismillah" above a Surah is taken from verse 1:1 of the source,
and the app never falls back to placeholder or generated Arabic. Ayah markers use the Arabic-Indic numerals produced by the app.

## Quran font
`public/fonts/uthmanic-hafs.otf` is the unmodified **KFGQPC Uthmanic Script HAFS** font (v0.09) by the King Fahd Glorious Quran Printing Complex.
Its embedded licence allows free use, copying and distribution, but it must not be sold, modified or reverse engineered.
The copy comes from the npm package `kfgqpc-uthmanic-script-hafs-regular`, a third-party repackaging; for release, replace the file
(same name) with the official download from https://qurancomplex.gov.sa and re-read the current licence.
Amiri Quran (OFL) is the fallback for any glyph the font lacks.
