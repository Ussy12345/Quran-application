// OPTIONAL. Keeps Quran Foundation API credentials on the server.
// UNTESTED: written from the public docs (https://api-docs.quran.foundation/). Check the token URL and
// header names in the docs for your environment (prelive vs production) before relying on it.
//
// Secrets:  supabase secrets set QF_CLIENT_ID=... QF_CLIENT_SECRET=... \
//           QF_OAUTH_URL=https://oauth2.quran.foundation QF_API_URL=https://apis.quran.foundation/content/api/v4
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}
const ALLOWED = /^\/(chapters|juzs|verses\/(by_chapter|by_page|by_juz|by_key)\/[^/]+|resources\/(translations|recitations)|recitations\/\d+\/by_chapter\/\d+|chapter_recitations\/\d+\/\d+)$/

let token: { value: string; exp: number } | null = null
async function getToken(): Promise<string> {
  if (token && token.exp > Date.now() + 30_000) return token.value
  const id = Deno.env.get("QF_CLIENT_ID")!, secret = Deno.env.get("QF_CLIENT_SECRET")!
  const res = await fetch(Deno.env.get("QF_OAUTH_URL")! + "/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(`${id}:${secret}`) },
    body: "grant_type=client_credentials&scope=content",
  })
  if (!res.ok) throw new Error("Token request failed: " + res.status)
  const j = await res.json()
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
  return token.value
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors })
  const url = new URL(req.url)
  const path = url.pathname.replace(/^.*\/quran-proxy/, "")
  if (!ALLOWED.test(path)) return new Response("Not allowed", { status: 403, headers: cors })
  try {
    const res = await fetch(Deno.env.get("QF_API_URL")! + path + url.search, {
      headers: { "x-auth-token": await getToken(), "x-client-id": Deno.env.get("QF_CLIENT_ID")! },
    })
    return new Response(res.body, { status: res.status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } })
  } catch (e) {
    return new Response(String(e), { status: 502, headers: cors })
  }
})
