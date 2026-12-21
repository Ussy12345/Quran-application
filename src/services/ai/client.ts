import { env } from "@/lib/env"
import { supabase } from "@/lib/supabase"
import type { AssessmentResult } from "@/types/db"
import type { Passage } from "@/types/quran"

export class AiServiceError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

export interface AiHealth { status: string; asr_configured: boolean; reference_source: "server_file" | "client_supplied" }

export const aiConfigured = Boolean(env.aiServiceUrl)

async function authHeader(): Promise<Record<string, string>> {
  if (!supabase) return {}
  const { data } = await supabase.auth.getSession()
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}
}

export async function aiHealth(): Promise<AiHealth> {
  if (!aiConfigured) throw new AiServiceError("The AI service URL is not configured (VITE_AI_SERVICE_URL).")
  try {
    const r = await fetch(env.aiServiceUrl.replace(/\/$/, "") + "/health")
    if (!r.ok) throw new AiServiceError(`AI service responded with ${r.status}.`, r.status)
    return (await r.json()) as AiHealth
  } catch (e) {
    if (e instanceof AiServiceError) throw e
    throw new AiServiceError("The AI service is not reachable. Start it or check VITE_AI_SERVICE_URL.")
  }
}

/** Server-side check of plan limits (SQL function in the migrations). Returns true when not using accounts. */
export async function canStartAssessment(): Promise<boolean> {
  if (!supabase) return true
  const { data, error } = await supabase.rpc("can_start_ai_assessment")
  if (error) throw new AiServiceError("Could not verify your plan. " + error.message)
  return Boolean(data)
}

export async function assessRecitation(audio: Blob, passage: Passage, referenceAyahs: string[]): Promise<AssessmentResult> {
  if (!aiConfigured) throw new AiServiceError("The AI service URL is not configured (VITE_AI_SERVICE_URL).")
  const form = new FormData()
  form.append("audio", audio, "recitation." + (audio.type.includes("mp4") ? "m4a" : "webm"))
  form.append("surah", String(passage.surah))
  form.append("from_ayah", String(passage.from))
  form.append("to_ayah", String(passage.to))
  form.append("reference_ayahs", JSON.stringify(referenceAyahs))
  let res: Response
  try {
    res = await fetch(env.aiServiceUrl.replace(/\/$/, "") + "/v1/assess", { method: "POST", body: form, headers: await authHeader() })
  } catch {
    throw new AiServiceError("The AI service is not reachable. Check your connection.")
  }
  if (!res.ok) {
    let detail = ""
    try { detail = ((await res.json()) as { detail?: string }).detail ?? "" } catch { /* not JSON */ }
    if (res.status === 401) throw new AiServiceError("Please sign in again to use recitation assessment.", 401)
    if (res.status === 429) throw new AiServiceError("Too many requests. Please wait a minute and try again.", 429)
    if (res.status === 503) throw new AiServiceError(detail || "Speech recognition is not configured on the AI service yet.", 503)
    if (res.status === 413) throw new AiServiceError("The recording is too long. Try a shorter passage.", 413)
    throw new AiServiceError(detail || `Assessment failed (${res.status}).`, res.status)
  }
  return (await res.json()) as AssessmentResult
}
