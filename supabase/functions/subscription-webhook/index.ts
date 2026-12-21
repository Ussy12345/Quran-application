// Boundary for payment-provider webhooks. NO PAYMENT PROVIDER IS CONNECTED.
// To go live: choose a provider, verify ITS signature here (do not trust the body), then upsert the row.
// Until SUBSCRIPTION_WEBHOOK_SECRET is set this function refuses every request.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

Deno.serve(async (req) => {
  const secret = Deno.env.get("SUBSCRIPTION_WEBHOOK_SECRET")
  if (!secret) return new Response("Subscriptions are not configured.", { status: 501 })
  if (req.method !== "POST" || req.headers.get("x-webhook-secret") !== secret) return new Response("Forbidden", { status: 403 })

  const b = await req.json().catch(() => null)
  if (!b || typeof b.user_id !== "string" || !["free", "premium", "teacher"].includes(b.plan) || !["active", "past_due", "canceled", "expired"].includes(b.status))
    return new Response("Bad request", { status: 400 })

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)
  const { error } = await admin.from("subscriptions").upsert({
    user_id: b.user_id, plan: b.plan, status: b.status, provider: b.provider ?? null,
    provider_ref: b.provider_ref ?? null, current_period_end: b.current_period_end ?? null,
  })
  if (error) return new Response(error.message, { status: 500 })
  return new Response("ok")
})
