import { RULES } from "@/utils/tajweed"

export default function TajweedLegend({ on, onToggle }: { on: boolean; onToggle: (v: boolean) => void }) {
  return (
    <div className="space-y-3 text-sm">
      <label className="flex items-center justify-between gap-3 font-medium">
        <span>Show Tajweed colours</span>
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} />
      </label>
      <p className="text-xs text-muted-foreground">
        The colours show where each rule applies. They come from the Quran content provider’s Tajweed data and may not cover every case.
        This app cannot hear whether you apply the rules, so learn and check them with a qualified teacher.
        If no colours appear, the provider is not supplying them right now.
      </p>
      <ul className="max-h-[45dvh] space-y-2 overflow-y-auto pe-1">
        {RULES.map((r) => (
          <li key={r.key} className="flex gap-3">
            <span aria-hidden="true" className="mt-1 size-3 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="min-w-0">
              <span className="font-medium">{r.en}</span> <span lang="ar" className="font-arabic text-muted-foreground">{r.ar}</span>
              <span className="block text-xs text-muted-foreground">{r.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
