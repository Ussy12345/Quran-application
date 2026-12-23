import { createBrowserRouter, type RouteObject } from "react-router-dom"
import AppShell from "@/components/navigation/AppShell"
import { RequireAccount } from "@/components/shared/Guards"
import { Spinner } from "@/components/shared/states"
import type { ComponentType, ReactNode } from "react"

type Mod = { default: ComponentType }
const page = (load: () => Promise<Mod>) => async () => ({ Component: (await load()).default })
const named = (load: () => Promise<Record<string, ComponentType>>, key: string) => async () => ({ Component: (await load())[key] })
const gated = (load: () => Promise<Mod>, feature: string) => async () => {
  const C = (await load()).default
  const Gated = () => <RequireAccount feature={feature}><C /></RequireAccount>
  return { Component: Gated }
}

const hydrate: ReactNode = <Spinner />

const routes: RouteObject[] = [
  // Outside the shell
  { path: "/hifz/test", lazy: gated(() => import("@/pages/Memorization/HifzTestLive"), "the Hifz test"), hydrateFallbackElement: hydrate },
  { path: "/recite", lazy: page(() => import("@/pages/Recitation/ReciteLive")), hydrateFallbackElement: hydrate },
  { path: "/quran/mushaf/:page", lazy: page(() => import("@/pages/Quran/MushafReader")), hydrateFallbackElement: hydrate },
  { path: "/splash", lazy: page(() => import("@/pages/Auth/Splash")) },
  { path: "/onboarding", lazy: page(() => import("@/pages/Auth/Onboarding")) },
  { path: "/welcome", lazy: page(() => import("@/pages/Auth/Welcome")) },
  { path: "/login", lazy: page(() => import("@/pages/Auth/Login")) },
  { path: "/signup", lazy: page(() => import("@/pages/Auth/SignUp")) },
  { path: "/forgot-password", lazy: page(() => import("@/pages/Auth/ForgotPassword")) },
  { path: "/reset-password", lazy: page(() => import("@/pages/Auth/ResetPassword")) },
  { path: "/verify-email", lazy: page(() => import("@/pages/Auth/VerifyEmail")) },
  {
    element: <AppShell />,
    hydrateFallbackElement: hydrate,
    children: [
      { index: true, lazy: page(() => import("@/pages/Home/Home")) },
      { path: "quran", lazy: page(() => import("@/pages/Quran/SurahDirectory")) },
      { path: "quran/surah/:id", lazy: page(() => import("@/pages/Quran/FlexibleReader")) },
      { path: "quran/juz/:n", lazy: page(() => import("@/pages/Quran/JuzRedirect")) },
      { path: "quran/reciters", lazy: page(() => import("@/pages/Quran/Reciters")) },
      { path: "quran/player", lazy: page(() => import("@/pages/Quran/AudioPlayerPage")) },
      { path: "recite/check", lazy: gated(() => import("@/pages/Recitation/Recite"), "recitation check") },
      { path: "recite/results/:id", lazy: gated(() => import("@/pages/Recitation/RecitationResults"), "recitation results") },
      { path: "hifz", lazy: gated(() => import("@/pages/Memorization/HifzDashboard"), "Hifz tracking") },
      { path: "hifz/practice", lazy: gated(() => import("@/pages/Memorization/HifzPractice"), "Hifz practice") },
      { path: "hifz/exam", lazy: gated(() => import("@/pages/Memorization/HifzExam"), "examination mode") },
      { path: "hifz/revision", lazy: gated(() => import("@/pages/Memorization/Revision"), "revision") },
      { path: "progress", lazy: gated(() => import("@/pages/Progress/Progress"), "progress tracking") },
      { path: "downloads", lazy: page(() => import("@/pages/Downloads/Downloads")) },
      { path: "profile", lazy: page(() => import("@/pages/Profile/Profile")) },
      { path: "settings", lazy: page(() => import("@/pages/Settings/Settings")) },
      { path: "subscription", lazy: page(() => import("@/pages/Settings/Subscription")) },
      { path: "privacy", lazy: named(() => import("@/pages/Legal/Legal") as Promise<Record<string, ComponentType>>, "Privacy") },
      { path: "terms", lazy: named(() => import("@/pages/Legal/Legal") as Promise<Record<string, ComponentType>>, "Terms") },
      { path: "*", lazy: page(() => import("@/pages/NotFound")) },
    ],
  },
]

export const router = createBrowserRouter(routes)
