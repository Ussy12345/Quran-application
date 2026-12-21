import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { BookOpen, Headphones, Mic, Brain, BarChart3 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { markOnboarded } from "@/components/shared/Guards"

const slides = [
  { icon: BookOpen, title: "Read the Quran", body: "The 604-page Madinah Mushaf, or a flexible reader with Ayah-by-Ayah navigation." },
  { icon: Headphones, title: "Listen to reciters", body: "Play any Surah or Ayah, repeat a range, change the speed, and download for offline." },
  { icon: Mic, title: "Practise recitation", body: "Recite aloud and get assistance spotting possible mistakes. It supports your practice, it does not replace a teacher." },
  { icon: Brain, title: "Memorize and revise", body: "Hide the text, recite from memory, and revise on a schedule that adapts to you." },
  { icon: BarChart3, title: "Track your progress", body: "See real activity from your own reading, Hifz and revision sessions." },
]

export default function Onboarding() {
  const [i, setI] = useState(0)
  const nav = useNavigate()
  const last = i === slides.length - 1
  const S = slides[i]
  const finish = (to: string) => { markOnboarded(); nav(to, { replace: true }) }
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-8">
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => finish("/")}>Skip</Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="grid size-24 place-items-center rounded-full bg-brand text-gold"><S.icon className="size-10" /></div>
        <h1 className="text-2xl font-semibold">{S.title}</h1>
        <p className="max-w-xs text-muted-foreground">{S.body}</p>
      </div>
      <div className="mb-6 flex justify-center gap-2" aria-hidden="true">
        {slides.map((_, k) => <span key={k} className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-primary" : "w-2 bg-border"}`} />)}
      </div>
      {last ? (
        <div className="flex flex-col gap-3">
          <Button size="lg" onClick={() => finish("/signup")}>Create account</Button>
          <Button size="lg" variant="outline" onClick={() => finish("/login")}>Sign in</Button>
          <Button variant="ghost" onClick={() => finish("/")}>Continue as guest</Button>
        </div>
      ) : (
        <Button size="lg" onClick={() => setI(i + 1)}>Next</Button>
      )}
    </div>
  )
}
