# Status report

## Checked in the build environment
* `npm run build` (TypeScript strict + Vite + service worker generation): passes.
* Frontend unit tests: 13 passing (revision scheduler, stats from real data only, passage validation, local repository incl. "not memorized until confirmed" and bookmark tombstones).
* AI service tests: 16 passing (alignment, missing/substituted/extra/repeated/order, confidence tiers, early-stop handling, unclear audio, no Tajweed claims, auth required, honest 503 without ASR, bad audio type).
  Tests use ordinary Arabic sentences, never Quranic text.

## NOT tested (no internet access to these services, no browser)
* Live calls to the Quran content API, audio hosting and the page `line_number` layout. **Run `npm run verify:quran` first**, then open Surah 1, Surah 2 and Mushaf pages 1, 2, 50, 604.
* Supabase: sign-up/login/OAuth/password reset, RLS behaviour, sync, edge functions, avatar upload.
* Microphone recording, waveform and the browser UI itself on phone/tablet/desktop (layouts are responsive by construction but unreviewed visually).
* Any real speech-recognition provider. Quality on Quranic Arabic is unknown until you test with qualified reciters.

## Needs your configuration
Supabase project + keys + migration; Google/Apple OAuth credentials; `delete-account` function; AI service host with an ASR provider; optional Tanzil file;
payment provider for paid plans (none connected, buttons say "Not available yet"); real PNG app icons for installable PWA/Android; privacy/terms review by a lawyer.

## Known limitations (honest list)
* **Tajweed is not assessed.** `ai-service/app/pronunciation` returns "not_validated" on purpose. Word-level alignment can also flag valid qira'at or stopping choices; the UI and notes say so.
* Confidence tiers come from alignment similarity and the provider's segment log-probabilities (when supplied); they have not been validated against teachers.
* Mushaf view follows official line breaks but is not glyph-exact (needs licensed QPC fonts). Surah header frames are simple.
* Arabic UI covers navigation and main screens; other strings fall back to English.
* Notifications: permission only; scheduled reminders need a push service.
* Teacher/institution tables and RLS exist; there is no teacher UI yet.
* The WebSocket endpoint `/v1/stream` exists on the service; the web app currently uses the HTTP endpoint after recording.
* Free-plan limit (5 AI assessments/day) is in `plan_limits` and enforced by the database function; the AI service records sessions with the user's own token.
* Capacitor is configured but not installed; no accessibility audit has been done.
