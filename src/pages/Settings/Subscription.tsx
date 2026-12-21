import { Check } from "lucide-react"
import PageHeader from "@/components/shared/PageHeader"
import { Notice, Spinner } from "@/components/shared/states"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAuth } from "@/app/AuthProvider"
import { useAsync } from "@/hooks/useAsync"
import { supabase } from "@/lib/supabase"

interface Sub { plan: string; status: string; current_period_end: string | null }

const PLANS = [
  { name: "Free", features: ["Complete Quran reader", "Basic reciter library", "Bookmarks", "Basic memorization and revision", "Offline reading", "Limited AI recitation assessment"] },
  { name: "Premium", features: ["Extended AI recitation sessions", "Advanced pronunciation assessment where validated", "Advanced memorization analytics", "More offline audio where permitted", "Advanced revision insights", "Detailed learning reports"] },
  { name: "Teacher & institution", features: ["Teacher dashboard", "Student management", "Assigned passages", "Student progress reports", "Teacher feedback"] },
]

export default function Subscription() {
  const { user } = useAuth()
  const sub = useAsync<Sub | null>(async () => {
    if (!supabase || !user) return null
    const { data, error } = await supabase.from("subscriptions").select("plan,status,current_period_end").maybeSingle()
    if (error) throw new Error(error.message)
    return data as Sub | null
  }, [user?.id])
  const plan = sub.data && sub.data.status === "active" ? sub.data.plan : "free"
  return (
    <>
      <PageHeader title="Subscription" />
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {sub.loading ? <Spinner /> : <Card className="p-4"><p className="text-sm text-muted-foreground">Current plan</p><p className="text-xl font-semibold capitalize">{plan}</p>{sub.data?.current_period_end && <p className="text-xs text-muted-foreground">Renews or ends {new Date(sub.data.current_period_end).toLocaleDateString()}</p>}</Card>}
        {sub.error && <p role="alert" className="text-sm text-destructive">{sub.error}</p>}
        <div className="grid gap-3 md:grid-cols-3">
          {PLANS.map((p) => (
            <Card key={p.name} className="space-y-3 p-4">
              <h2 className="font-semibold">{p.name}</h2>
              <ul className="space-y-1.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>)}</ul>
              {p.name !== "Free" && <Button disabled className="w-full" variant="outline">Not available yet</Button>}
            </Card>
          ))}
        </div>
        <Notice>Paid plans are not on sale yet. When they launch, your plan will be confirmed by our server, never by this app alone. No advertisements are ever shown on Quran pages, recitation or correction feedback.</Notice>
      </div>
    </>
  )
}
