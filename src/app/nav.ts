import { Home, BookOpen, Mic, Brain, User } from "lucide-react"
import type { Key } from "@/i18n"

export const mainNav: { to: string; key: Key; icon: typeof Home; end: boolean }[] = [
  { to: "/", key: "home", icon: Home, end: true },
  { to: "/quran", key: "quran", icon: BookOpen, end: false },
  { to: "/recite", key: "recite", icon: Mic, end: false },
  { to: "/hifz", key: "hifz", icon: Brain, end: false },
  { to: "/profile", key: "profile", icon: User, end: false },
]
