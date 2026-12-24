export interface Chapter {
  id: number
  name_simple: string
  name_arabic: string
  translated_name?: { name: string }
  revelation_place: string
  verses_count: number
  pages: [number, number]
  bismillah_pre: boolean
}

/** A piece of a word; `rule` is the Tajweed rule that colours it (when known). */
export interface Seg { text: string; rule?: string }

export interface Word {
  position: number
  char_type_name: "word" | "end" | "pause" | string
  text_uthmani?: string
  text_indopak?: string
  tj?: Seg[]
  line_number?: number
  page_number?: number
}

export interface Verse {
  id: number
  verse_key: string // "2:255"
  verse_number: number
  page_number: number
  juz_number: number
  hizb_number?: number
  text_uthmani: string
  text_indopak?: string
  text_uthmani_tajweed?: string
  words?: Word[]
  translations?: { id: number; text: string; resource_id: number }[]
}

export interface Juz {
  id: number
  juz_number: number
  verse_mapping: Record<string, string>
  verses_count: number
}

export interface Reciter {
  id: number
  name: string
  style?: string
}

export interface TranslationInfo {
  id: number
  name: string
  author_name: string
  language_name: string
}

export interface VerseAudio {
  verse_key: string
  url: string
}

export interface Passage {
  surah: number
  from: number
  to: number
}
