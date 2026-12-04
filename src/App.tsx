import { useEffect } from "react"
import Lenis from "lenis"
import EaselShowcaseTemplate from "@/components/ui/easel-showcase-template"

function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, anchors: { offset: -80 }, autoRaf: true })
    return () => lenis.destroy()
  }, [])
}

export default function App() {
  useSmoothScroll()
  return <EaselShowcaseTemplate />
}
