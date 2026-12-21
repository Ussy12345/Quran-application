import { useEffect, useRef } from "react"

export default function Waveform({ analyser, active }: { analyser: AnalyserNode | null; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext("2d")
    if (!g) return
    let raf = 0
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 0)
    const draw = () => {
      const w = c.width, h = c.height
      g.clearRect(0, 0, w, h)
      const bars = 48
      const color = getComputedStyle(document.documentElement).getPropertyValue("--primary") || "#123D32"
      g.fillStyle = color
      if (analyser && active) analyser.getByteFrequencyData(data)
      for (let i = 0; i < bars; i++) {
        const v = analyser && active ? data[Math.floor((i / bars) * data.length * 0.6)] / 255 : 0.06
        const bh = Math.max(3, v * h)
        g.fillRect(i * (w / bars) + 2, (h - bh) / 2, w / bars - 4, bh)
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [analyser, active])
  return <canvas ref={ref} width={480} height={72} className="h-[72px] w-full" role="img" aria-label="Microphone level" />
}
