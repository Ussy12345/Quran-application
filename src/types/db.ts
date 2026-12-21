export type MemStatus = "learning" | "memorized" | "needs_practice"

export interface MemorizationItem {
  id: string
  surah: number
  from_ayah: number
  to_ayah: number
  status: MemStatus
  confirmed_at: string | null
  created_at: string
  updated_at: string
  // revision scheduling
  ease: number
  interval_days: number
  repetitions: number
  lapses: number
  due_at: string | null
  last_reviewed_at: string | null
}

export interface RevisionEntry {
  id: string
  item_id: string
  reviewed_at: string
  rating: 0 | 1 | 2 | 3 // 0 forgot, 1 hard, 2 good, 3 easy
  source: "self" | "exam" | "ai"
  ai_score: number | null
}

export interface Bookmark {
  id: string
  surah: number
  ayah: number
  page: number | null
  note: string | null
  created_at: string
}

export interface ReadingPosition {
  surah: number
  ayah: number
  page: number
  mode: "mushaf" | "flexible"
  updated_at: string
}

export interface ActivityEvent {
  id: string
  type: "read" | "revision" | "recitation" | "hifz"
  at: string
  page?: number
  surah?: number
}

export interface Goals {
  daily_pages: number
  daily_hifz_ayahs: number
}

export interface Prefs {
  theme: "light" | "dark"
  lang: "en" | "ar"
  reciter_name: string
  arabic_font_scale: number
  translation_id: number | null
  show_translation: boolean
}

export interface RecitationFinding {
  ayah: number
  word_index: number
  kind: "missing" | "substituted" | "extra" | "repeated" | "order"
  expected: string | null
  heard: string | null
  confidence: number
  tier: "high" | "medium" | "low"
  message: string
}

export interface AssessmentResult {
  session_id: string
  passage_identified: boolean
  overall_confidence: number
  overall_tier: "high" | "medium" | "low"
  findings: RecitationFinding[]
  transcript: string
  reference_verified: boolean
  notes: string[]
}

export interface StoredRecitation {
  id: string
  surah: number
  from: number
  to: number
  at: string
  result: AssessmentResult
}
