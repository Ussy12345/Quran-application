// Deletes the calling user's account. ON DELETE CASCADE removes all learning data.
// Deploy: supabase functions deploy delete-account
// Secrets (set automatically by Supabase): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors })

  const authHeader = req.headers.get("Authorization")
  if (!authHeader) return new Response("Unauthorized", { status: 401, headers: cors })

  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user }, error } = await userClient.auth.getUser()
  if (error || !user) return new Response("Unauthorized", { status: 401, headers: cors })

  const body = await req.json().catch(() => ({}))
  if (body?.confirm !== true) return new Response("Confirmation required", { status: 400, headers: cors })

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
  await admin.storage.from("avatars").remove([`${user.id}/avatar`])
  const del = await admin.auth.admin.deleteUser(user.id)
  if (del.error) return new Response(del.error.message, { status: 500, headers: cors })
  return new Response(JSON.stringify({ deleted: true }), { headers: { ...cors, "Content-Type": "application/json" } })
})
