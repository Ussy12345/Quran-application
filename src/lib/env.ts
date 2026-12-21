export const env = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "",
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "",
  quranApiBase: (import.meta.env.VITE_QURAN_API_BASE as string | undefined) ?? "https://api.quran.com/api/v4",
  quranAudioBase: (import.meta.env.VITE_QURAN_AUDIO_BASE as string | undefined) ?? "https://verses.quran.com/",
  everyAyahBase: (import.meta.env.VITE_EVERYAYAH_BASE as string | undefined) ?? "https://everyayah.com/data",
  aiServiceUrl: (import.meta.env.VITE_AI_SERVICE_URL as string | undefined) ?? "",
}
