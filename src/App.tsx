import { useEffect } from "react"
import Lenis from "lenis"
import EaselShowcaseTemplate from "@/components/ui/easel-showcase-template"

function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    // syncTouch: on phones Lenis also drives touch scrolling, so the page and the scroll animations move in the same frame
    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.9, syncTouch: true, allowNestedScroll: true, anchors: { offset: -80 }, autoRaf: true })
    lenis.on("scroll", () => window.dispatchEvent(new Event("ea:scroll")))
    return () => lenis.destroy()
  }, [])
}

export default function App() {
  useSmoothScroll()
  return <EaselShowcaseTemplate />
}
