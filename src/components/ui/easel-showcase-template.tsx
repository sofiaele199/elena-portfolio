"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

// Adapted for Elena Jiménez Flores from the Easel Showcase Template by Kedhareswer Naidu (MIT). Original description:
// a fanned deck of work that collapses and re-deals itself down a staircase as you scroll, a pinned
// "whether you're…" paragraph that inks in word by word while its deck riffles, a folder that files the
// cards away, drifting avatar bands, a bento of projects, a banner that shrinks into a portrait wall,
// pricing cards and a lime marquee whose doodles drop and pile up with real collisions.
// Every picture is a generated original served from the component site (see README).
//
// Motion (read frame by frame off the reference recording, 1440 × 862 viewport, see README):
//   words: blur(8px) + 0.25em rise → sharp, 0.7s cubic-bezier(.22,1,.36,1), 70ms per word
//   hero intro: top card rises from below the fold rotating −32° → −6° in 0.9s, the deck appears
//   under it at 1.0s, fans out 1.35s → 2.35s (ease-in-out), tags pop at 2.3s
//   stage 1 (340vh pin): fan → stack 6–28%, stack sinks 10–34%, slides to the first stair 34–46%,
//   deals down the staircase 44–72% (20ms stagger per card in progress)
//   stage 2 (380vh pin): paragraph inks 0–32% while the deck riffles; stair 34–58%; filed into the
//   folder 60–84%; doodles pop at 70%
//   stage 3 (300vh pin): banner 94vw → 390 × 460 card 0–50%; portrait wall rises 35–60%

// #region motion
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 → 1 as p runs from a to b */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
/** pinned-stage progress: 0 when the stage top meets the viewport top, 1 when the pin is released */
export const stageProgress = (top: number, stageH: number, pinH: number) => clamp(-top / Math.max(1, stageH - pinH))

export type Pose = { x: number; y: number; s: number; r: number; ry: number; o: number }
export const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  s: lerp(a.s, b.s, t),
  r: lerp(a.r, b.r, t),
  ry: lerp(a.ry, b.ry, t),
  o: lerp(a.o, b.o, t),
})
/** layout unit: 1 at 1440px, smaller on tablets, phone-sized below 768 */
export const unit = (w: number) => (w >= 1024 ? w / 1440 : w >= 768 ? w / 1180 : Math.max(0.5, w / 640))
/** the stage unit: never larger than the height allows (a 1580 × 847 window must not outgrow its pin) */
export const unitWH = (w: number, h: number) => Math.min(unit(w), Math.max(0.5, h / 862))

export const DECK = 8 // stage-1 cards, 260 × 282 base
/** hero fan: cards spread left → right, the last one in front */
export function fanPose(i: number, n: number, w: number, h: number): Pose {
  const u = unitWH(w, h)
  const d = i - (n - 1) / 2
  const step = w < 768 ? Math.min(40, (w - 150) / (n - 1)) : 120 * u
  return { x: w / 2 + d * step, y: h * (w < 768 ? 0.6 : 0.65) + d * d * 1.2 * u, s: 0.92 * u, r: d * 2.4, ry: -18, o: 1 }
}
/** collapsed deck around a centre */
export function stackPose(i: number, n: number, cx: number, cy: number, w: number, h: number): Pose {
  const u = unitWH(w, h)
  const d = i - (n - 1) / 2
  return { x: cx + d * 2.5 * u, y: cy - d * 1.8 * u, s: 0.84 * u, r: d * 1.6 - 5, ry: -10, o: 1 }
}
/** the showcase staircase: down and to the right, running off the edge */
export function stairPose(i: number, w: number, h: number): Pose {
  const u = unitWH(w, h)
  if (w < 768) return { x: w * 0.27 + i * w * 0.13, y: h * 0.66 + i * h * 0.035, s: 0.62 * u, r: 0, ry: -8, o: 1 }
  return { x: w * 0.473 + i * 155 * u, y: h * 0.62 + i * 40 * u, s: u, r: 0, ry: -12, o: 1 }
}

export const DECK2 = 7 // stage-2 cards: perfume, info, then five photos; 230 × 230 base (info 230 × 280)
/** stage 2 staircase from the top-left corner */
export function stair2Pose(j: number, w: number, h: number): Pose {
  const u = unitWH(w, h)
  if (w < 768) return { x: w * 0.2 + j * w * 0.1, y: h * 0.3 + j * h * 0.075, s: 0.55 * u, r: 0, ry: -6, o: 1 }
  return { x: 190 * u + j * 172 * u, y: h * 0.22 + j * h * 0.1, s: u, r: 0, ry: -8, o: 1 }
}
/** folder geometry: left, top, cell size, gap (px) */
export function folderBox(w: number, h: number) {
  const u = unitWH(w, h)
  if (w < 768) {
    const fw = w * 0.88
    const gap = 8
    const cell = (fw - 2 * gap) / 3
    return { x: w * 0.06, y: h * 0.42, w: fw, cell, gap, head: 92 }
  }
  // keep the folder clear of the vision copy column on narrow desktops / tablets
  const textRight = Math.min(102, w * 0.071) + 380
  const fw = Math.min(606 * u, w - textRight - 40 - 24)
  const k = fw / (606 * u)
  const gap = 12 * u * k
  return { x: w - (k < 1 ? 24 : 102 * u) - fw, y: h / 2 - 290 * u * k, w: fw, cell: (fw - 2 * gap) / 3, gap, head: 140 * u * k }
}
/** where card j lands in the folder (the info card has no slot) */
export const FOLDER_SLOT = [3, -1, 0, 1, 2, 4, 5]
export function folderPose(j: number, w: number, h: number): Pose {
  const f = folderBox(w, h)
  const slot = Math.max(0, FOLDER_SLOT[j])
  const c = slot % 3
  const r = Math.floor(slot / 3)
  return {
    x: f.x + f.cell / 2 + c * (f.cell + f.gap),
    y: f.y + f.head + f.cell / 2 + r * (f.cell + f.gap),
    s: f.cell / 230,
    r: 0,
    ry: 0,
    o: FOLDER_SLOT[j] < 0 ? 0 : 1,
  }
}

/** how inked word i of n is while the paragraph progress runs 0 → 1 (0.18 floor, two-word ramp) */
export const inkAt = (q: number, i: number, n: number) => 0.18 + 0.82 * clamp((q * (n + 2) - i) / 2)

/** stage 3: the banner rectangle at progress p */
export function bannerRect(p: number, w: number, h: number) {
  const u = unitWH(w, h)
  const t = easeInOut(seg(p, 0, 0.5))
  const cw = Math.min(390 * u, w * 0.62)
  const ch = cw * (460 / 390)
  const a = { x: w * 0.03, y: h * 0.76, w: w * 0.94, h: h * 0.9 }
  const b = { x: w / 2 - cw / 2, y: h * 0.53 - ch / 2, w: cw, h: ch }
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), rad: lerp(18, 16, t) }
}
/** stage 3: the portrait wall, 5 columns × 3 rows around the banner */
export function wallPose(k: number, w: number, h: number) {
  const u = unitWH(w, h)
  const cols = w < 768 ? 3 : 5
  const c = k % cols
  const r = Math.floor(k / cols)
  const pitch = w < 768 ? w * 0.33 : 246 * u
  return { x: w / 2 + (c - (cols - 1) / 2) * pitch, y: h * [0.21, 0.53, 0.86][r] }
}

// The lime band's doodles: circles under gravity, bouncing off the box and each other.
export type Ball = { x: number; y: number; vx: number; vy: number; a: number; r: number }
export function stepBalls(bs: Ball[], W: number, H: number, dt: number, g = 2600) {
  for (const b of bs) {
    b.vy += g * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    if (b.y + b.r > H) {
      b.y = H - b.r
      b.vy = -b.vy * 0.28
      b.vx *= 0.92
      if (Math.abs(b.vy) < 30) b.vy = 0
    }
    if (b.x - b.r < 0) {
      b.x = b.r
      b.vx = Math.abs(b.vx) * 0.4
    }
    if (b.x + b.r > W) {
      b.x = W - b.r
      b.vx = -Math.abs(b.vx) * 0.4
    }
    b.a += (b.vx * dt * 180) / (Math.PI * b.r)
  }
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const p = bs[i]
      const q = bs[j]
      const dx = q.x - p.x
      const dy = q.y - p.y
      const d = Math.hypot(dx, dy) || 0.001
      const min = p.r + q.r
      if (d >= min) continue
      const nx = dx / d
      const ny = dy / d
      const push = (min - d) / 2
      p.x -= nx * push
      p.y -= ny * push
      q.x += nx * push
      q.y += ny * push
      const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny
      if (rel < 0) {
        const imp = (-(1 + 0.25) * rel) / 2
        p.vx -= imp * nx
        p.vy -= imp * ny
        q.vx += imp * nx
        q.vy += imp * ny
      }
    }
  }
}
export const settled = (bs: Ball[]) => bs.every((b) => Math.abs(b.vx) < 6 && Math.abs(b.vy) < 6)
// #endregion

import IMGS from "../../imgs.json"
const IMG = IMGS as Record<string, string>

// stage 1 deck, back → front (the last card is the one that rises first)
const DECK_IMG = ["acc0", "meka0", "billing0", "asterlane1", "merdulie2", "asterlane0", "meka2", "merdulie0"]
// stage 2 deck: perfume, info card, five photos (b5 on top)
const DECK2_IMG = ["merdulie1", "", "billing1", "acc1", "meka1", "asterlane2", "merdulie-app"]
const AV_TOP = ["Shopify", "Shopify POS", "Klaviyo", "GA4", "Google Ads", "Merchant Center", "Meta Ads", "ShopMy", "Make", "Telegram bots", "Adobe Creative Cloud", "Canva", "Higgsfield"]
const AV_BOT = ["HTML", "CSS", "JavaScript", "WordPress", "GitHub", "Vercel", "Supabase", "Resend", "Claude Code", "Codex", "ChatGPT", "Fal"]
const WALL = ["merdulie1", "acc2", "billing2", "meka1", "asterlane2", "merdulie2", "billing0", "", "acc0", "meka2", "asterlane1", "billing1", "merdulie0", "meka0", "acc1"]
type Result = { t: string; c: string }
const ARCHIVE: Result[] = [
  { t: "UX design", c: "#6D6943" },
  { t: "Custom code", c: "#48372F" },
  { t: "SEO", c: "#C8A1B1" },
  { t: "Google", c: "#6D6943" },
  { t: "Lifecycle email", c: "#48372F" },
  { t: "Automation", c: "#C8A1B1" },
]
const SLIDES = ["merdulie-desktop", "billingcontrol", "acc", "meka", "asterlane"]
const SLIDE_NAMES = ["Merdulié · Luxury fashion e-commerce", "Billing Control · Medical billing, San Juan", "ACC Puerto Rico · American College of Cardiology", "MEKA Consulting · Strategic consulting", "Asterlane Digital · My web and social studio"]
type Project = { id: string; name: string; kind: string; img: string; host: string; url: string; d: string; spec: [string, string][]; bg: string; fg: string; study?: string }
const PROJECTS: Project[] = [
  { id: "merdulie", name: "Merdulié", kind: "Luxury fashion e-commerce", img: "merdulie-desktop", host: "merdulie.com", url: "https://merdulie.com/", bg: "#FBFAF6", fg: "#48372F", study: "#merdulie",
    d: "A luxury fashion storefront on Shopify, redesigned and rebuilt end to end, with a custom size predictor and a home-screen web app. I also handle its SEO, lifecycle email, Google and automation.",
    spec: [["Platform", "Shopify, custom theme code"], ["Role", "Head of Digital Commerce"], ["Scope", "UX, custom code, SEO, email, Google, automation"]] },
  { id: "billing", name: "Billing Control", kind: "Medical billing firm, San Juan", img: "billingcontrol", host: "billingcontrolpr.com", url: "https://www.billingcontrolpr.com/", bg: "#6D6943", fg: "#F4F3EE",
    d: "A bilingual site that explains a complex service simply. Its centerpiece is an interactive viewer that walks practices through the firm's 11-step billing cycle.",
    spec: [["Built with", "Custom code, Vercel"], ["Languages", "Spanish and English"], ["Features", "Process viewer, routed inquiry form"]] },
  { id: "acc", name: "ACC Puerto Rico", kind: "American College of Cardiology, PR Chapter", img: "acc", host: "accpuertorico.org", url: "https://accpuertorico.org/", bg: "#E9E1D6", fg: "#48372F",
    d: "The chapter's home for members and patients: leadership, news and guidelines, meeting galleries from 2021 to 2026, and patient resources in two languages.",
    spec: [["Built with", "WordPress, Elementor"], ["Audience", "Cardiologists, members and patients"], ["Features", "Membership paths, member login, media archive"]] },
  { id: "meka", name: "MEKA Consulting", kind: "Strategic consulting firm", img: "meka", host: "mekaconsultingllc.com", url: "https://www.mekaconsultingllc.com/", bg: "#48372F", fg: "#F4F3EE",
    d: "A sharp single-page site built around one action: book a meeting. Six service areas, a content ecosystem and a live social feed.",
    spec: [["Built with", "Custom code"], ["Languages", "English and Spanish"], ["Features", "Calendly booking, Instagram feed, animated hero"]] },
  { id: "asterlane", name: "Asterlane Digital", kind: "My web and social studio", img: "asterlane", host: "asterlanedigital.com", url: "https://www.asterlanedigital.com/", bg: "#C8A1B1", fg: "#48372F",
    d: "My studio's own site, built to show rather than tell. Visitors type their brand and watch a site compile live, then write their brief in an interactive form.",
    spec: [["Built with", "Custom code"], ["Role", "Founder, designer and developer"], ["Features", "Boot sequence, live-build demo, brief builder"]] },
  { id: "ingenio", name: "Ingenio Billing", kind: "Medical and dental billing, Puerto Rico", img: "ingenio", host: "ingeniobilling.com", url: "https://ingeniobilling.com/", bg: "#FBFAF6", fg: "#48372F",
    d: "A warm, bilingual site for a revenue cycle management firm. It leads with proof, a 96 to 99% collection rate, then walks practices through services, process and team, with WhatsApp one tap away.",
    spec: [["Built with", "Custom code, Vercel"], ["Languages", "Spanish and English"], ["Features", "Animated stats, service guide, WhatsApp contact, cookie consent"]] },
  { id: "kuates", name: "Kuates", kind: "Sandwich food truck, San Juan", img: "kuate", host: "kuatespr.com", url: "https://kuatespr.com/", bg: "#6D6943", fg: "#F4F3EE",
    d: "A bold, playful site for a food truck. The full menu by time of day, two simple ways to order, walk-up or online for pickup, and hours and directions one tap away.",
    spec: [["Built with", "Shopify, custom theme code"], ["Language", "Spanish"], ["Features", "Daypart menu, online pickup ordering, hours and directions"]] },
]
const SLIDE_URLS = ["https://merdulie.com/", "https://www.billingcontrolpr.com/", "https://accpuertorico.org/", "https://www.mekaconsultingllc.com/", "https://www.asterlanedigital.com/"]
// things built for fun: a playable phone. Hotspots are % boxes on the 1170 × 2532 screenshots
type Hot = [number, number, number, number, number, string]
const TABS: Hot[] = [[0, 92.5, 25, 7.5, 1, "Budget"], [25, 92.5, 25, 7.5, 2, "Tasks"], [50, 92.5, 25, 7.5, 3, "To buy"], [75, 92.5, 25, 7.5, 4, "Guests"], [4, 2.5, 13, 6, 0, "Back to projects"], [69, 2.5, 13, 6, 5, "Share project"]]
const PLOT = {
  name: "Plot",
  url: "https://plotwellevents.vercel.app/",
  host: "plotwellevents.vercel.app",
  blurb: "An event planner I built for myself that keeps each event's budget, tasks, shopping list and guest list in one shared app that works offline.",
  stack: ["Coded with Claude Code and GitHub Copilot", "Supabase backend"],
  screens: [
    { k: "plot-projects", t: "Every event at a glance", d: "What's left in each budget, open tasks and RSVPs due this week, on one home screen.", hot: [[82, 2.5, 14, 6, 6, "Notifications"], [4, 73, 92, 18.5, 1, "Open Spring Pop-Up"]] as Hot[] },
    { k: "plot-budget", t: "A budget that tells the truth", d: "Spent versus committed, deposits and due dates, even vendors billed in euros at the day's rate.", hot: TABS },
    { k: "plot-tasks", t: "Tasks with a deadline", d: "Overdue, this week and later. Assign anyone on the project and switch between list and board.", hot: TABS },
    { k: "plot-tobuy", t: "A shopping list that does the math", d: "Check items off as you buy them and the prices land in the budget on their own.", hot: TABS },
    { k: "plot-guests", t: "Guests and RSVPs", d: "Confirmed, pending, maybe or declined, with plus-ones and groups you can search.", hot: TABS },
    { k: "plot-sharing", t: "Share it, on your terms", d: "Invite a partner to edit or a florist to view, and choose who gets to see the money.", hot: TABS },
    { k: "plot-reminders", t: "Gentle nudges", d: "Reminders for overdue tasks, guests who haven't replied and payments coming up.", hot: [[82, 55.5, 14, 6, 0, "Close notifications"], [0, 0, 100, 52, 0, "Close notifications"]] as Hot[] },
  ],
}

const CLIENTS = ["Merdulié", "Billing Control", "ACC Puerto Rico", "MEKA Consulting", "Asterlane Digital", "Ingenio Billing", "Kuates", "Mer de Lumière"]
const NAV = [["Work", "#work"], ["Projects", "#projects"], ["Merdulié", "#merdulie"], ["Process", "#process"], ["Contact", "mail"], ["Toolkit", "#toolkit"], ["Education", "#education"]]

// line-art doodles: one path set per icon, drawn on a 24-unit grid
const DOODLES = [
  "M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z",
  "M12 3l7 9-7 9-7-9z M5 12h14",
  "M12 8a4 4 0 1 0 .01 0 M8 15a4 4 0 1 0 .01 0 M16 15a4 4 0 1 0 .01 0",
  "M4 12l16-7-6 16-3-7z",
  "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  "M6 18c0-8 5-12 12-12 0 7-4 12-12 12z M6 18l7-7",
  "M13 3L5 13h6l-1 8 8-10h-6z",
  "M12 3l6 4v10l-6 4-6-4V7z M12 3v18 M6 7l12 10 M18 7L6 17",
  "M12 4a8 8 0 1 0 .01 0 M12 4v16 M4 12h16 M6.5 6.5l11 11",
  "M5 19l4-12 4 8 3-5 3 9z",
  "M12 5v14 M5 12h14 M7 7l10 10 M17 7L7 17",
  "M8 4h8l3 6-7 10L5 10z M5 10h14 M10 4l2 6 2-6",
  "M4 16c4-8 12-8 16 0 M8 16a4 4 0 0 0 8 0",
  "M6 6h12v12H6z M9 9h6v6H9z",
]

const CERTS = [
  { k: "cert-google", by: "Google · Coursera", t: "Project Management Professional Certificate", d: "Dec 2026 · 7 courses", w: 1600, h: 1236, url: "https://coursera.org/verify/professional-cert/SBF7Z778P39A" },
  { k: "cert-vogue", by: "Vogue College of Fashion", t: "Marketing Digital y Comunicación de Moda y Lujo", d: "May to Aug 2025", w: 1131, h: 1600 },
  { k: "cert-hubspot", by: "HubSpot Academy", t: "Digital Marketing Certified", d: "Oct 2024", w: 1140, h: 880 },
]

const MENU = [["Home", "#top"], ["Work", "#work"], ["Process", "#process"], ["Toolkit", "#toolkit"], ["Merdulié", "#merdulie"], ["Behind the store", "#results"], ["Projects", "#projects"], ["Things I've built", "#built"], ["Education", "#education"], ["Contact", "mail"]]

const ICON = {
  logo: "M5 19c1-6 4-10 9-12M14 7c-1 3-1 6 1 8M14 7c3-1 5 0 6 2M14 7c-2-2-5-2-7 0M14 7c0-2 1-3 3-4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c1-4 4-6 7-6s6 2 7 6",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  left: "M14 6l-6 6 6 6",
  right: "M10 6l6 6-6 6",
  up: "M6 14l6-6 6 6",
  down: "M6 10l6 6 6-6",
  play: "M8 5v14l11-7z",
  heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  pen: "M4 20l4-1 11-11-3-3L5 16zM14 6l3 3",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  spark: "M12 3v6M12 15v6M3 12h6M15 12h6",
  out: "M7 17L17 7M9 7h8v8",
}

function Svg({ d, size = 16, stroke = 1.6, fill = "none" }: { d: string; size?: number; stroke?: number; fill?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={fill} stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

type Part = string | [string, string]
/** words that blur in one after another when an ancestor gets .ea-in; "\n" breaks the line */
function Words({ parts, at = 0 }: { parts: Part[]; at?: number }) {
  let i = at
  const out: ReactNode[] = []
  parts.forEach((p, pi) => {
    const txt = typeof p === "string" ? p : p[0]
    const cls = typeof p === "string" ? "" : p[1]
    if (txt === "\n") {
      out.push(<br key={"br" + pi} />)
      return
    }
    txt
      .split(" ")
      .filter(Boolean)
      .forEach((w, wi) => {
        out.push(
          <span key={pi + "-" + wi} className={"ea-w" + (cls ? " " + cls : "")} style={{ ["--i" as string]: i++ } as CSSProperties}>
            {w}
          </span>,
          " ",
        )
      })
  })
  return <>{out}</>
}

export interface EaselShowcaseTemplateProps {
  /** height of the hero and of every pinned stage; a definite length (never a percentage) */
  height?: string
  /** contact address for every call to action */
  email?: string
  /** where the pictures live; defaults to the component site */
  assetBase?: string
  className?: string
  style?: CSSProperties
}

export default function EaselShowcaseTemplate({
  height = "100svh",
  email = "jimenezelenasofia@gmail.com",
  assetBase,
  className,
  style,
}: EaselShowcaseTemplateProps) {
  const pic = (k: string) => (assetBase ? assetBase.replace(/\/?$/, "/") + k + ".webp" : IMG[k] || "")
  const mail = "mailto:" + email

  const rootRef = useRef(null as HTMLDivElement | null)
  const navRef = useRef(null as HTMLElement | null)
  const s1 = useRef(null as HTMLDivElement | null)
  const pin1 = useRef(null as HTMLDivElement | null)
  const heroText = useRef(null as HTMLDivElement | null)
  const showText = useRef(null as HTMLDivElement | null)
  const deck = useRef([] as (HTMLDivElement | null)[])
  const s2 = useRef(null as HTMLDivElement | null)
  const pin2 = useRef(null as HTMLDivElement | null)
  const whether = useRef(null as HTMLDivElement | null)
  const vision = useRef(null as HTMLDivElement | null)
  const folder = useRef(null as HTMLDivElement | null)
  const deck2 = useRef([] as (HTMLDivElement | null)[])
  const s3 = useRef(null as HTMLDivElement | null)
  const pin3 = useRef(null as HTMLDivElement | null)
  const banner = useRef(null as HTMLDivElement | null)
  const appRow = useRef(null as HTMLDivElement | null)
  const wall = useRef([] as (HTMLDivElement | null)[])
  const bands = useRef(null as HTMLElement | null)
  const bandA = useRef(null as HTMLDivElement | null)
  const bandB = useRef(null as HTMLDivElement | null)
  const limeRef = useRef(null as HTMLDivElement | null)
  const pile = useRef(null as HTMLDivElement | null)
  const balls = useRef([] as (HTMLSpanElement | null)[])

  const [slide, setSlide] = useState(0)
  const [arc, setArc] = useState({ at: 0, end: false, sp: 0, vis: 1 })
  const rail = useRef(null as HTMLDivElement | null)
  const railStep = (dir: number) => {
    const r = rail.current
    const c = r?.querySelector(".ea-arc") as HTMLElement | null
    if (r && c) r.scrollBy({ left: dir * (c.offsetWidth + 16), behavior: "smooth" })
  }
  const railSync = () => {
    const r = rail.current
    if (!r) return
    const max = r.scrollWidth - r.clientWidth
    setArc({ at: r.scrollLeft, end: r.scrollLeft >= max - 2, sp: max > 0 ? r.scrollLeft / max : 0, vis: r.scrollWidth ? r.clientWidth / r.scrollWidth : 1 })
  }
  const railDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = rail.current
    if (!r || e.pointerType !== "mouse" || e.button !== 0) return
    const x0 = e.clientX
    const s0 = r.scrollLeft
    let moved = false
    r.classList.add("ea-dragging")
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 4) moved = true
      r.scrollLeft = s0 - (ev.clientX - x0)
    }
    const up = () => {
      r.classList.remove("ea-dragging")
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      if (moved) {
        const c = r.querySelector(".ea-arc") as HTMLElement | null
        if (c) {
          const w = c.offsetWidth + 16
          const max = r.scrollWidth - r.clientWidth
          if (r.scrollLeft < max - 2) r.scrollTo({ left: Math.min(max, Math.round(r.scrollLeft / w) * w), behavior: "smooth" })
        }
      }
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }
  useEffect(() => {
    railSync()
    window.addEventListener("resize", railSync)
    return () => window.removeEventListener("resize", railSync)
  }, [])
  const [file, setFile] = useState(0)
  const [scr, setScr] = useState(0)
  const [tapped, setTapped] = useState(false)
  const builtSteps = useRef(null as HTMLOListElement | null)
  useEffect(() => {
    const ol = builtSteps.current
    if (!ol) return
    const mob = window.matchMedia("(max-width:767px)")
    const io = new IntersectionObserver(
      (es) => {
        if (mob.matches) return
        for (const e of es) if (e.isIntersecting) setScr(Number((e.target as HTMLElement).dataset.i))
      },
      { rootMargin: "-50% 0px -50% 0px" },
    )
    ol.querySelectorAll("li").forEach((li) => io.observe(li))
    const onSwipe = () => {
      if (!mob.matches) return
      const li = ol.querySelector("li")
      if (li) setScr(clamp(Math.round(ol.scrollLeft / (li.offsetWidth + 12)), 0, PLOT.screens.length - 1))
    }
    ol.addEventListener("scroll", onSwipe, { passive: true })
    return () => {
      io.disconnect()
      ol.removeEventListener("scroll", onSwipe)
    }
  }, [])
  const goScr = (i: number) => {
    setScr(i)
    setTapped(true)
    const ol = builtSteps.current
    const li = ol?.children[i] as HTMLElement | undefined
    if (ol && li && window.matchMedia("(max-width:767px)").matches) ol.scrollTo({ left: li.offsetLeft - ol.offsetLeft, behavior: "smooth" })
  }
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false) }
    const onDown = (e: PointerEvent) => { if (!navRef.current?.contains(e.target as Node)) setMenu(false) }
    window.addEventListener("keydown", onKey)
    window.addEventListener("pointerdown", onDown)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("pointerdown", onDown)
    }
  }, [menu])

  // certificate lightbox: Escape or a backdrop click closes it, focus returns to the paper that opened it
  const [cert, setCert] = useState(-1)
  const certBtn = useRef(null as HTMLElement | null)
  const certClose = useRef(null as HTMLButtonElement | null)
  useEffect(() => {
    if (cert < 0) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setCert(-1) }
    const html = document.documentElement
    const prev = html.style.overflow
    html.style.overflow = "hidden"
    certClose.current?.focus()
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      html.style.overflow = prev
      certBtn.current?.focus()
    }
  }, [cert])

  // toolkit rows: auto-drift, but they are real scrollers you can drag, swipe or trackpad through
  useEffect(() => {
    const rows = [bandA.current, bandB.current].filter(Boolean) as HTMLDivElement[]
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    const st = rows.map((el, i) => ({ el, dir: i ? -1 : 1, pos: 0, hold: 0, hover: false, drag: null as null | { x: number; sl: number; id: number } }))
    const half = (el: HTMLElement) => el.scrollWidth / 2
    const wrap = (r: (typeof st)[0]) => {
      const h = half(r.el)
      if (h <= r.el.clientWidth) return
      if (r.el.scrollLeft >= h) r.el.scrollLeft -= h
      else if (r.el.scrollLeft <= 0) r.el.scrollLeft += h
    }
    const offs: (() => void)[] = []
    st.forEach((r) => {
      const el = r.el
      r.pos = r.dir < 0 ? half(el) : 0
      el.scrollLeft = r.pos
      const pause = () => { r.hold = performance.now() + 2500 }
      const onScroll = () => {
        if (Math.abs(el.scrollLeft - r.pos) > 1.5) { pause(); wrap(r) }
        r.pos = el.scrollLeft
      }
      const onEnter = () => { r.hover = true }
      const onLeave = () => { r.hover = false }
      const onDown = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return
        r.drag = { x: e.clientX, sl: el.scrollLeft, id: e.pointerId }
        el.classList.add("ea-grabbing")
      }
      const onMove = (e: PointerEvent) => {
        if (!r.drag || e.pointerId !== r.drag.id) return
        if (Math.abs(e.clientX - r.drag.x) > 3 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId)
        el.scrollLeft = r.drag.sl - (e.clientX - r.drag.x)
        if (el.scrollLeft >= half(el) || el.scrollLeft <= 0) { wrap(r); r.drag.sl = el.scrollLeft + (e.clientX - r.drag.x) }
        pause()
      }
      const onUp = () => { r.drag = null; el.classList.remove("ea-grabbing") }
      el.addEventListener("scroll", onScroll, { passive: true })
      el.addEventListener("pointerenter", onEnter)
      el.addEventListener("pointerleave", onLeave)
      el.addEventListener("pointerdown", onDown)
      el.addEventListener("pointermove", onMove)
      el.addEventListener("pointerup", onUp)
      el.addEventListener("pointercancel", onUp)
      el.addEventListener("touchstart", pause, { passive: true })
      offs.push(() => {
        el.removeEventListener("scroll", onScroll)
        el.removeEventListener("pointerenter", onEnter)
        el.removeEventListener("pointerleave", onLeave)
        el.removeEventListener("pointerdown", onDown)
        el.removeEventListener("pointermove", onMove)
        el.removeEventListener("pointerup", onUp)
        el.removeEventListener("pointercancel", onUp)
        el.removeEventListener("touchstart", pause)
      })
    })
    let raf = 0
    let last = performance.now()
    let seen = false
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    if (bands.current) io.observe(bands.current)
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000
      last = now
      if (seen && !reduce.matches) st.forEach((r) => {
        if (r.hover || r.drag || now < r.hold) return
        const h = half(r.el)
        if (h <= r.el.clientWidth) return
        r.pos += r.dir * (h / (r.dir < 0 ? 70 : 80)) * dt
        if (r.pos >= h) r.pos -= h
        if (r.pos <= 0) r.pos += h
        r.el.scrollLeft = r.pos
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); io.disconnect(); offs.forEach((o) => o()) }
  }, [])
  const [liked, setLiked] = useState(false)
  const dark = false

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    let reduced = mq.matches
    const onMq = () => {
      reduced = mq.matches
      root.classList.toggle("ea-reduce", reduced)
      kick()
    }
    root.classList.toggle("ea-reduce", reduced)
    root.classList.add("ea-ready")
    const t0 = performance.now()
    let raf = 0
    let lastT = t0

    // physics state for the lime pile
    const sim = { on: false, bs: [] as Ball[], W: 0, H: 0, started: false }
    const startPile = () => {
      const box = pile.current
      if (!box || sim.started) return
      sim.started = true
      sim.W = box.clientWidth
      sim.H = box.clientHeight
      const n = balls.current.length
      const r = sim.W < 500 ? 24 : 36
      sim.bs = balls.current.map((_, i) => ({
        x: r + ((i * 0.618 * (sim.W - 2 * r)) % (sim.W - 2 * r)),
        y: -60 - i * 70 - (i % 3) * 30,
        vx: (i % 2 ? 1 : -1) * (40 + (i * 37) % 90),
        vy: 0,
        a: (i * 47) % 360,
        r,
      }))
      if (reduced || n === 0) {
        for (let k = 0; k < 900; k++) stepBalls(sim.bs, sim.W, sim.H, 1 / 120)
      } else sim.on = true
    }
    const drawPile = () => {
      sim.bs.forEach((b, i) => {
        const el = balls.current[i]
        if (el) el.style.transform = "translate3d(" + (b.x - b.r).toFixed(1) + "px," + (b.y - b.r).toFixed(1) + "px,0) rotate(" + b.a.toFixed(1) + "deg)"
      })
    }

    const setPose = (el: HTMLElement | null, p: Pose, bw: number, bh: number) => {
      if (!el) return
      el.style.transform =
        "translate3d(" + (p.x - bw / 2).toFixed(1) + "px," + (p.y - bh / 2).toFixed(1) + "px,0) perspective(1400px) rotateY(" + p.ry.toFixed(2) + "deg) rotate(" + p.r.toFixed(2) + "deg) scale(" + p.s.toFixed(4) + ")"
      el.style.opacity = p.o.toFixed(3)
    }
    const flag = (el: HTMLElement | null, cls: string, on: boolean) => el && el.classList.toggle(cls, on)

    const frame = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, (now - lastT) / 1000)
      lastT = now
      const t = reduced ? 99 : (now - t0) / 1000
      const w = root.clientWidth
      let again = false
      flag(navRef.current, "ea-solid", root.getBoundingClientRect().top < -40)

      // ---- stage 1: hero fan → stack → showcase staircase
      const st1 = s1.current
      const pn1 = pin1.current
      if (st1 && pn1) {
        const h = pn1.clientHeight
        const r = st1.getBoundingClientRect()
        const p = stageProgress(r.top, st1.offsetHeight, h)
        const fanIn = easeInOut(seg(t, 1.35, 2.35))
        const k1 = easeInOut(seg(p, 0.06, 0.28))
        const fanAmt = fanIn * (1 - k1)
        const cy = lerp(h * (w < 768 ? 0.6 : 0.65), h * 0.8, easeInOut(seg(p, 0.1, 0.34)))
        const m2 = easeInOut(seg(p, 0.34, 0.46))
        // keep the staircase clear of the "what I do" copy and buttons at any viewport size
        let sdy = 0
        const sh = showText.current
        if (sh) {
          const pr = pn1.getBoundingClientRect()
          let right = 0, bottom = 0
          sh.querySelectorAll(".ea-h2,.ea-body,.ea-btn,.ea-ghost").forEach((el) => {
            const b = el.getBoundingClientRect()
            right = Math.max(right, b.right - pr.left)
            bottom = Math.max(bottom, b.bottom - pr.top)
          })
          const z = stairPose(0, w, h)
          const cardLeft = z.x - 130 * z.s
          const cardTop = z.y - 141 * z.s
          if (cardLeft < right + 16) sdy = Math.max(0, bottom + 28 - cardTop)
        }
        pn1.style.setProperty("--sdy", sdy.toFixed(1) + "px")
        const stair = (i: number) => {
          const q = stairPose(i, w, h)
          return { ...q, y: q.y + sdy }
        }
        const s0 = stair(0)
        const cx = lerp(w / 2, s0.x, m2)
        const cyy = lerp(cy, s0.y, m2)
        const rise = easeOut(seg(t, 0.35, 1.25))
        for (let i = 0; i < DECK; i++) {
          let pose = mixPose(stackPose(i, DECK, cx, cyy, w, h), fanPose(i, DECK, w, h), fanAmt)
          const ti = easeInOut(seg(p, 0.44 + i * 0.02, 0.62 + i * 0.02))
          if (ti > 0) pose = mixPose(pose, stair(i), ti)
          if (i === DECK - 1 && t < 1.6) {
            pose = { ...pose, y: lerp(h + 260, pose.y, rise), r: lerp(-32, pose.r, easeInOut(seg(t, 0.6, 1.6))), ry: lerp(0, pose.ry, rise) }
          } else if (i < DECK - 1) pose.o = seg(t, 0.95, 1.15)
          setPose(deck.current[i], pose, 260, 282)
        }
        const ht = heroText.current
        if (ht) {
          const foot = ht.querySelector(".ea-hero-foot") as HTMLElement | null
          if (foot) {
            const f = fanPose(0, DECK, w, h)
            foot.style.top = (fanPose(3, DECK, w, h).y + 141 * f.s + 26 - ht.offsetTop).toFixed(1) + "px"
            // the copy under the fan leaves before the deck collapses onto it
            foot.style.opacity = (1 - seg(p, 0.03, 0.12)).toFixed(3)
          }
          const a = easeInOut(seg(p, 0.04, 0.3))
          ht.style.transform = "translate3d(0," + (-a * h * 0.42).toFixed(1) + "px,0)"
          ht.style.opacity = (1 - seg(p, 0.2, 0.34)).toFixed(3)
          ht.style.visibility = p > 0.36 ? "hidden" : "visible"
        }
        flag(pn1, "ea-tags1", t > 2.3 && p < 0.2)
        flag(pn1, "ea-tags2", p > 0.68)
        flag(showText.current, "ea-in", p > 0.4)
        if (t < 2.6) again = true
      }

      // ---- stage 2: inked paragraph + riffling deck → staircase → folder
      const st2 = s2.current
      const pn2 = pin2.current
      if (st2 && pn2) {
        const h = pn2.clientHeight
        const r = st2.getBoundingClientRect()
        const p = 0.32 + 0.68 * stageProgress(r.top, st2.offsetHeight, h)
        const q = seg(p, 0, 0.32)
        const u = unitWH(w, h)
        const cx = w < 768 ? w * 0.5 : w * 0.52
        const cy = w < 768 ? h * 0.3 : h * 0.33
        for (let j = 0; j < DECK2; j++) {
          const d = j - (DECK2 - 1) / 2
          const lift = Math.max(0, Math.sin(clamp(q * 6 - (DECK2 - 1 - j) * 0.7, 0, 1) * Math.PI))
          let pose: Pose = {
            x: cx + d * 7 * u + lift * 40 * u * (j % 2 ? 1 : -1),
            y: cy - d * 3 * u - lift * 70 * u,
            s: (w < 768 ? 0.62 : 1.05) * u,
            r: d * 5 + Math.sin(q * 7 + j) * 5 + lift * 12,
            ry: -6,
            o: j === 1 ? 0 : 1,
          }
          const tj = easeInOut(seg(p, 0.34 + j * 0.015, 0.52 + j * 0.015))
          if (tj > 0) pose = mixPose(pose, stair2Pose(j, w, h), tj)
          if (j === 1) pose.o = seg(p, 0.36, 0.46) * (1 - seg(p, 0.58, 0.66))
          const order = Math.max(0, FOLDER_SLOT[j])
          const fj = easeInOut(seg(p, 0.6 + order * 0.015, 0.78 + order * 0.015))
          if (fj > 0 && j !== 1) pose = mixPose(pose, folderPose(j, w, h), fj)
          setPose(deck2.current[j], pose, 230, j === 1 ? 280 : 230)
        }
        const words = pn2.querySelectorAll(".ea-sw")
        words.forEach((el, i) => {
          ;(el as HTMLElement).style.opacity = inkAt(reduced ? 1 : q, i, words.length).toFixed(3)
        })
        const wt = whether.current
        if (wt) {
          const a = seg(p, 0.3, 0.4)
          wt.style.opacity = (1 - a).toFixed(3)
          wt.style.transform = "translate3d(0," + (-a * 60).toFixed(1) + "px,0)"
          wt.style.visibility = p > 0.42 ? "hidden" : "visible"
        }
        const fd = folder.current
        if (fd) {
          const f = folderBox(w, h)
          const a = easeOut(seg(p, 0.6, 0.74))
          fd.style.left = f.x.toFixed(1) + "px"
          fd.style.top = f.y.toFixed(1) + "px"
          fd.style.width = f.w.toFixed(1) + "px"
          fd.style.height = (f.head + 2 * f.cell + f.gap + (w < 768 ? 10 : 28 * u)).toFixed(1) + "px"
          fd.style.opacity = a.toFixed(3)
          fd.style.transform = "translate3d(0," + ((1 - a) * 40).toFixed(1) + "px,0)"
        }
        flag(vision.current, "ea-in", p > 0.66)
        flag(pn2, "ea-doodled", p > 0.7)
      }

      // ---- stage 3: banner shrinks into the centre of a portrait wall
      const st3 = s3.current
      const pn3 = pin3.current
      if (st3 && pn3) {
        const h = pn3.clientHeight
        const r = st3.getBoundingClientRect()
        const p = stageProgress(r.top, st3.offsetHeight, h)
        const b = bannerRect(p, w, h)
        const bn = banner.current
        if (bn) {
          bn.style.left = b.x.toFixed(1) + "px"
          bn.style.top = b.y.toFixed(1) + "px"
          bn.style.width = b.w.toFixed(1) + "px"
          bn.style.height = b.h.toFixed(1) + "px"
          bn.style.borderRadius = b.rad.toFixed(1) + "px"
        }
        flag(pn3, "ea-card-on", p > 0.52)
        const ar = appRow.current
        if (ar) {
          ar.style.transform = "translate3d(-50%," + (-seg(p, 0, 0.4) * h * 0.4).toFixed(1) + "px,0)"
          ar.style.opacity = (1 - seg(p, 0.12, 0.32)).toFixed(3)
        }
        const u = unitWH(w, h)
        const tw = w < 768 ? w * 0.27 : 195 * u
        const th = tw * (210 / 195)
        wall.current.forEach((el, k) => {
          if (!el) return
          const wp = wallPose(k, w, h)
          const a = easeOut(seg(p, 0.35 + (k % 5) * 0.03, 0.55 + (k % 5) * 0.03))
          const dx = (wp.x - w / 2) * (1 - a) * 0.5
          const dy = (wp.y - h * 0.53) * (1 - a) * 0.5
          el.style.width = tw.toFixed(1) + "px"
          el.style.height = th.toFixed(1) + "px"
          el.style.transform = "translate3d(" + (wp.x - tw / 2 + dx).toFixed(1) + "px," + (wp.y - th / 2 + dy).toFixed(1) + "px,0) scale(" + (0.7 + 0.3 * a).toFixed(3) + ")"
          el.style.opacity = a.toFixed(3)
        })
      }

      // ---- avatar bands drift apart with scroll
      const bd = bands.current
      if (bd) {
        const r = bd.getBoundingClientRect()
        const vh = window.innerHeight
        const pr = clamp((vh - r.top) / (vh + r.height))
        const u = unit(w)
        bd.style.setProperty("--bp", (pr * u).toFixed(3))
      }

      // ---- doodles fall once the lime block is on screen
      const lm = limeRef.current
      if (lm) {
        const r = lm.getBoundingClientRect()
        const vh = window.innerHeight
        if (r.top < vh * 0.7 && r.bottom > 0) startPile()
      }
      if (sim.on) {
        const sub = 4
        for (let k = 0; k < sub; k++) stepBalls(sim.bs, sim.W, sim.H, dt / sub)
        if (settled(sim.bs) && sim.bs.every((b) => b.y > 0)) sim.on = false
        else again = true
      }
      if (sim.started) drawPile()

      if (again) raf = requestAnimationFrame(frame)
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }
    kick()

    // a cursor shove through the pile wakes it up again
    const onPile = (e: PointerEvent) => {
      const box = pile.current
      if (!box || !sim.started || reduced) return
      const rb = box.getBoundingClientRect()
      const mx = e.clientX - rb.left
      const my = e.clientY - rb.top
      let hit = false
      for (const b of sim.bs) {
        const dx = b.x - mx
        const dy = b.y - my
        const d = Math.hypot(dx, dy)
        if (d < b.r * 2.2) {
          b.vx += (dx / (d || 1)) * 520
          b.vy -= 520 + Math.random() * 300
          hit = true
        }
      }
      if (hit) {
        sim.on = true
        kick()
      }
    }
    const pileEl = pile.current
    pileEl?.addEventListener("pointermove", onPile)

    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) (e.target as HTMLElement).classList.add("ea-in")
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    )
    root.querySelectorAll("[data-rv]").forEach((el) => io.observe(el))

    const onResize = () => {
      if (pile.current && sim.started) {
        sim.W = pile.current.clientWidth
        sim.H = pile.current.clientHeight
        sim.on = true
      }
      kick()
    }
    // Lenis fires this inside its own frame: draw now instead of a frame later, so cards never trail the page
    const tick = () => {
      if (raf) cancelAnimationFrame(raf)
      frame(performance.now())
    }
    window.addEventListener("ea:scroll", tick)
    window.addEventListener("scroll", kick, { passive: true })
    window.addEventListener("resize", onResize)
    mq.addEventListener("change", onMq)
    const heroIn = window.setTimeout(() => heroText.current?.classList.add("ea-in"), reduced ? 0 : 150)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(heroIn)
      io.disconnect()
      pileEl?.removeEventListener("pointermove", onPile)
      window.removeEventListener("ea:scroll", tick)
      window.removeEventListener("scroll", kick)
      window.removeEventListener("resize", onResize)
      mq.removeEventListener("change", onMq)
    }
  }, [])

  // --ea-k shortens the pinned stages on phones (set in the max-width:767px block)
  const stage = (n: number) => ({ height: "calc(" + height + " * " + n + " * var(--ea-k, 1))" })

  return (
    <div ref={rootRef} className={"ea-root" + (dark ? " ea-dark" : "") + (className ? " " + className : "")} style={style}>
      <style>{CSS}</style>

      <header ref={navRef} className="ea-nav">
        <a className="ea-brand" href="#top" aria-label="Elena Jiménez Flores, home">
          <span className="ea-logo ea-mono">EJ</span>
          <span>
            Elena Jiménez
            <small>Creative / Digital / Commerce</small>
          </span>
        </a>
        <nav className="ea-links" aria-label="Main">
          {NAV.map(([l, h], i) => (
            <a key={l} className="ea-link" href={h === "mail" ? mail : h}>
              {i === 1 && <i className="ea-dot" aria-hidden="true" />}
              {l}
            </a>
          ))}
        </nav>
        <div className="ea-tools">
          <button type="button" className={"ea-round ea-burger" + (menu ? " ea-open" : "")} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} aria-controls="ea-menu" onClick={() => setMenu((m) => !m)}>
            <i /><i /><i />
          </button>
        </div>
        <nav id="ea-menu" className={"ea-menu" + (menu ? " ea-open" : "")} aria-label="All sections">
          <p className="ea-menu-k">Jump to</p>
          <ol>
            {MENU.map(([l, h], i) => (
              <li key={h} style={{ ["--i" as string]: i } as CSSProperties}>
                <a href={h === "mail" ? mail : h} onClick={() => setMenu(false)}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {l}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </header>

      {/* ---------- stage 1: hero → showcase ---------- */}
      <section ref={s1} id="top" className="ea-stage" style={stage(3.4)} aria-label="Introduction">
        <div ref={pin1} className="ea-pin" style={{ height }}>
          <div ref={heroText} className="ea-hero">
            <p className="ea-script ea-fade" style={{ ["--d" as string]: ".2s" } as CSSProperties}>
              Hola, soy Elena
            </p>
            <h1 className="ea-h1">
              <Words parts={["I build online stores", "\n", "and the systems", ["that grow them.", "ea-red"]]} />
            </h1>
            <div className="ea-hero-foot">
              <p className="ea-fade" style={{ ["--d" as string]: "1.9s" } as CSSProperties}>
                Digital commerce lead and web developer in Puerto Rico. E-commerce, SEO, email, paid media and custom code.
              </p>
              <div className="ea-btns ea-fade" style={{ ["--d" as string]: "2.05s" } as CSSProperties}>
                <a className="ea-btn" href={mail}>
                  Let&apos;s talk
                </a>
                <a className="ea-ghost" href="#work">
                  See the work
                </a>
              </div>
            </div>
          </div>
          <span className="ea-tag ea-t1 ea-blue">E-commerce</span>
          <span className="ea-tag ea-t2 ea-mint">SEO and Google</span>

          <div ref={showText} className="ea-show">
            <p className="ea-eyebrow">
              <Words parts={["WHAT I DO"]} />
            </p>
            <h2 className="ea-h2 ea-big">
              <Words parts={["Plan, build,", "\n", ["launch and report", "ea-red"], "\n", "from one desk."]} at={2} />
            </h2>
            <p className="ea-body ea-wrapp">
              <Words parts={["I connect strategy to execution: plan the campaign, build the page, launch it and report what worked."]} at={9} />
            </p>
            <div className="ea-btns ea-late">
              <a className="ea-btn" href={mail}>
                Start a project
              </a>
              <a className="ea-ghost" href="#merdulie">
                See the case study
              </a>
            </div>
          </div>
          <span className="ea-tag ea-t3 ea-redtag">Shopify</span>
          <span className="ea-tag ea-t4 ea-ink">Custom code</span>
          <div className="ea-updown" aria-hidden="true">
            <Svg d={ICON.up} size={12} />
            <Svg d={ICON.down} size={12} />
          </div>

          <div className="ea-deck" aria-hidden="true">
            {DECK_IMG.map((k, i) => (
              <div key={k} ref={(el) => { deck.current[i] = el }} className="ea-card ea-c1">
                <img decoding="async" src={pic(k)} alt="" width={260} height={282} draggable={false} style={{ objectPosition: "top" }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- gateway banner ---------- */}
      <section id="work" className="ea-sec ea-gate" aria-label="Selected websites">
        <div className="ea-wrap">
          <div data-rv className="ea-gate-head">
            <p className="ea-eyebrow">
              <Words parts={["SELECTED WEBSITES"]} />
            </p>
            <h2 className="ea-h2">
              <Words parts={["Designed, coded", "\n", "and live."]} at={2} />
            </h2>
            <span className="ea-tag ea-ink ea-pop ea-t5">7 sites, 1 desk</span>
          </div>
          <div className="ea-banner" data-rv>
            {SLIDES.map((k, i) => (
              <img decoding="async" key={k} src={pic(k)} alt={i === slide ? SLIDE_NAMES[i] + " homepage" : ""} className={i === slide ? "on" : ""} width={1400} height={560} draggable={false} style={{ objectPosition: "top" }} />
            ))}
            <span className="ea-switch" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="ea-more" aria-hidden="true">
              <Svg d={ICON.dots} size={18} stroke={3} />
            </span>
            <a className="ea-watch" aria-live="polite" href={SLIDE_URLS[slide]} target="_blank" rel="noopener noreferrer">
              <Svg d={ICON.globe} size={11} />
              {SLIDE_NAMES[slide]}
              <Svg d={ICON.out} size={11} stroke={2} />
            </a>
            <div className="ea-arrows">
              <button type="button" aria-label="Previous picture" onClick={() => setSlide((s) => (s + SLIDES.length - 1) % SLIDES.length)}>
                <Svg d={ICON.left} size={12} stroke={2} />
              </button>
              <button type="button" aria-label="Next picture" onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}>
                <Svg d={ICON.right} size={12} stroke={2} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- trusted by ---------- */}
      <section className="ea-sec ea-trust ea-rule" aria-label="Clients">
        <div className="ea-wrap" data-rv>
          <div className="ea-trust-head">
            <div>
              <h2 className="ea-h3">
                <Words parts={["Built with", ["good company.", "ea-grey"]]} />
              </h2>
              <p className="ea-small ea-late">Fashion, healthcare and professional services, from first idea to measurable growth.</p>
            </div>
            <div className="ea-mini-arrows" aria-hidden="true">
              <Svg d={ICON.left} size={11} stroke={2} />
              <Svg d={ICON.right} size={11} stroke={2} />
            </div>
          </div>
        </div>
        <div className="ea-logos" aria-label="Merdulié, Billing Control, ACC Puerto Rico, MEKA Consulting, Asterlane Digital, Mer de Lumière">
          <div className="ea-logos-track">
            {[0, 1].map((rep) =>
              CLIENTS.map((c, i) => (
                <span key={rep + c} className="ea-logo-item" aria-hidden={rep === 1}>
                  <Svg d={[ICON.globe, ICON.spark, ICON.grid, ICON.eye, ICON.heart, ICON.pen][i]} size={18} />
                  {c}
                </span>
              )),
            )}
          </div>
        </div>
      </section>

      {/* ---------- stage 2: whether → staircase → folder ---------- */}
      <section ref={s2} id="process" className="ea-stage" style={stage(2.6)} aria-label="How I work">
        <div ref={pin2} className="ea-pin" style={{ height }}>
          <div ref={folder} className="ea-folder" aria-hidden="true">
            <div className="ea-folder-tab">
              <span>Commerce</span>
              <b>
                <i className="ea-dot" /> Build
              </b>
            </div>
            <div className="ea-folder-bar">
              <span>Growth</span>
            </div>
          </div>

          <div ref={vision} className="ea-vision">
            <span className="ea-eye">
              <Svg d={ICON.eye} size={16} />
            </span>
            <h2 className="ea-h2 ea-mid">
              <Words parts={["Where brand", "\n", "meets engineering."]} />
            </h2>
            <p className="ea-small ea-wrapv">
              <Words parts={["I care how a brand feels, and I can build the website, the campaign and the reporting that prove it works."]} at={5} />
            </p>
            <a className="ea-textlink ea-late" href="#merdulie">
              See the case study
            </a>
          </div>
          <div className="ea-doodles" aria-hidden="true">
            {DOODLES.slice(0, 9).map((d, i) => (
              <span key={i} className="ea-doodle" style={{ ["--i" as string]: i } as CSSProperties}>
                <Svg d={d} size={40} stroke={1.3} />
              </span>
            ))}
          </div>

          <div className="ea-deck" aria-hidden="true">
            {DECK2_IMG.map((k, j) =>
              j === 1 ? (
                <div key="info" ref={(el) => { deck2.current[j] = el }} className="ea-card ea-info">
                  <span className="ea-info-dot" />
                  <b>
                    From first idea
                    <br />
                    to measurable growth
                  </b>
                  <small>How I work</small>
                  <p>One person across strategy, design, code and reporting, in English and Spanish.</p>
                </div>
              ) : (
                <div key={k + j} ref={(el) => { deck2.current[j] = el }} className="ea-card ea-c2">
                  <img decoding="async" src={pic(k)} alt="" width={230} height={230} draggable={false} style={{ objectPosition: "top" }} />
                </div>
              ),
            )}
          </div>
          <span className="ea-tag ea-orange ea-t8">Make</span>
        </div>
      </section>

      {/* ---------- avatar bands ---------- */}
      <section ref={bands} id="toolkit" className="ea-bands" aria-label="Toolkit">
        <div ref={bandA} className="ea-band ea-band-a" role="region" aria-label="Commerce and marketing tools" tabIndex={0}>
          {[...AV_TOP, ...AV_TOP].map((k, n) => { const i = n % AV_TOP.length; return (
            <span key={n} data-dup={n >= AV_TOP.length || undefined} aria-hidden={n >= AV_TOP.length || undefined} className={"ea-av ea-tool ea-tool" + (i % 4)} style={{ ["--y" as string]: ((i * 37) % 5) * 12 - 24 + "px" } as CSSProperties}>
              {k}
            </span>
          )})}
        </div>
        <div className="ea-bands-mid" data-rv>
          <span className="ea-spark" aria-hidden="true">
            <Svg d={ICON.logo} size={14} stroke={2} />
          </span>
          <h2 className="ea-h2 ea-center">
            <Words parts={["Commerce on one side,", "\n", "code on the other."]} />
          </h2>
          <p className="ea-small ea-center">
            <Words parts={["I use AI-assisted development to ship custom features fast, then verify every change before it goes live."]} at={7} />
          </p>
        </div>
        <div ref={bandB} className="ea-band ea-band-b" role="region" aria-label="Development tools" tabIndex={0}>
          {[...AV_BOT, ...AV_BOT].map((k, n) => { const i = n % AV_BOT.length; return (
            <span key={n} data-dup={n >= AV_BOT.length || undefined} aria-hidden={n >= AV_BOT.length || undefined} className={"ea-av ea-tool ea-tool" + ((i + 2) % 4)} style={{ ["--y" as string]: ((i * 53) % 5) * 12 - 24 + "px" } as CSSProperties}>
              {k}
            </span>
          )})}
        </div>
      </section>

      {/* ---------- story bento ---------- */}
      <section id="merdulie" className="ea-sec ea-story ea-rule" aria-label="Merdulié case study">
        <div className="ea-wrap">
          <div data-rv className="ea-center-head">
            <p className="ea-eyebrow">
              <Words parts={["FEATURED", ["CASE STUDY", "ea-bluew"]]} />
            </p>
            <h2 className="ea-h2 ea-center">
              <Words parts={["Merdulié,", "\n", "designed and built."]} at={3} />
            </h2>
            <a className="ea-visit" href="https://merdulie.com/" target="_blank" rel="noopener noreferrer">
              Visit merdulie.com <Svg d={ICON.out} size={12} stroke={2} />
            </a>
          </div>
          <div className="ea-bento">
            <div className="ea-col">
              <article className="ea-bcard ea-b1" data-rv>
                <span className="ea-label">
                  <Svg d={ICON.grid} size={9} /> Storefront
                </span>
                <div className="ea-pile" aria-hidden="true">
                  <img decoding="async" src={pic("merdulie1")} alt="" width={150} height={150} style={{ objectPosition: "top" }} />
                  <img decoding="async" src={pic("merdulie2")} alt="" width={150} height={150} style={{ objectPosition: "top" }} />
                  <img decoding="async" src={pic("merdulie0")} alt="" width={150} height={150} style={{ objectPosition: "top" }} />
                  <span className="ea-tag ea-blue ea-t9">Shopify</span>
                </div>
                <h3 className="ea-h4">A full rebuild on Shopify</h3>
                <p className="ea-small">Redesign and rebuild of a luxury fashion storefront, with integrations, merchandising and launch QA.</p>
                <span className="ea-chipbtn">Storefront</span>
              </article>
              <article className="ea-bcard ea-img" data-rv>
                <div className="ea-photo">
                  <img decoding="async" src={pic("merdulie-desktop")} alt="Merdulié homepage on desktop" width={550} height={300} style={{ objectPosition: "top" }} />
                </div>
                <h3 className="ea-h4">SEO and Google</h3>
                <p className="ea-small">Technical SEO, site speed and metadata across the catalog, plus Merchant Center feeds and Search and Shopping campaigns.</p>
                <span className="ea-chipbtn">SEO and Google Ads</span>
              </article>
            </div>
            <div className="ea-col ea-col-r">
              <article className="ea-bcard ea-img" data-rv>
                <div className="ea-photo ea-blueph">
                  <img decoding="async" src={pic("merdulie-app")} alt="Merdulié home-screen web app" width={550} height={300} style={{ objectPosition: "top" }} />
                </div>
                <h3 className="ea-h4">Custom code: a size predictor and an app</h3>
                <p className="ea-small">A size predictor and a home-screen web app with branded icons and app-style navigation.</p>
                <span className="ea-chipbtn">Custom code</span>
              </article>
              <article className="ea-bcard ea-phone-wrap" data-rv>
                <span className="ea-pen" aria-hidden="true">
                  <Svg d={ICON.pen} size={13} />
                </span>
                <div className="ea-phone">
                  <small>What I handle</small>
                  <ul className="ea-phone-list">
                    {["UX and design", "Custom code", "SEO", "Lifecycle email", "Automation", "Google"].map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- archive carousel ---------- */}
      <section id="results" className={"ea-sec ea-market ea-rule" + (arc.vis >= 0.995 ? " ea-fits" : "")} aria-label="What I do for Merdulié">
        <div className="ea-wrap">
          <div className="ea-market-grid">
            <div data-rv className="ea-market-head">
              <p className="ea-eyebrow">
                <Words parts={["BEHIND", ["THE STORE", "ea-purplew"]]} />
              </p>
              <h2 className="ea-h2">
                <Words parts={["One store,", "\n", "every channel."]} at={2} />
              </h2>
              <p className="ea-small ea-wrapm">
                <Words parts={["What I design, build and run for Merdulié, from the storefront to the inbox."]} at={4} />
              </p>
              <div className="ea-mini-arrows ea-arc-arrows">
                <button type="button" aria-label="Previous project" onClick={() => railStep(-1)} disabled={arc.at <= 2}>
                  <Svg d={ICON.left} size={11} stroke={2} />
                </button>
                <button type="button" aria-label="Next project" onClick={() => railStep(1)} disabled={arc.end}>
                  <Svg d={ICON.right} size={11} stroke={2} />
                </button>
              </div>
            </div>
            <div className="ea-market-right" data-rv>
              <a className="ea-viewall" href="#merdulie">
                Merdulié
              </a>
              <div className="ea-rail" ref={rail} onScroll={railSync} onPointerDown={railDrag} tabIndex={0} aria-label="What I do for Merdulié, scroll sideways">
                <div className="ea-rail-track">
                  {ARCHIVE.map((a, i) => (
                    <figure key={a.t} className="ea-arc" style={{ ["--i" as string]: i } as CSSProperties}>
                      <div className="ea-res" style={{ background: a.c, color: a.c === "#C8A1B1" ? "#48372F" : "#F4F3EE" }}>
                        <b>{a.t}</b>
                      </div>
                    </figure>
                  ))}
                </div>
              </div>
              <div className="ea-progress" aria-hidden="true">
                <i style={{ ["--sp" as string]: arc.sp, ["--vis" as string]: arc.vis } as CSSProperties} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- stage 3: banner → portrait wall ---------- */}
      <section ref={s3} className="ea-stage ea-rule" style={stage(3)} aria-label="Asterlane Digital">
        <div ref={pin3} className="ea-pin" style={{ height }}>
          <div ref={appRow} className="ea-lead">
            <p className="ea-eyebrow">
              MY <span className="ea-orangew">STUDIO</span>
            </p>
            <h2 className="ea-h2 ea-center">
              Asterlane Digital,
              <br />
              up close.
            </h2>
            <p className="ea-small ea-center">I founded Asterlane Digital to bring the same approach to growing businesses: websites and social, built and run in one place.</p>
          </div>
          {WALL.map((k, i) =>
            k ? (
              <div key={k} ref={(el) => { wall.current[i] = el }} className="ea-wall" aria-hidden="true">
                <img decoding="async" src={pic(k)} alt="" width={195} height={210} style={{ objectPosition: "top" }} />
              </div>
            ) : null,
          )}
          <div ref={banner} className="ea-orange">
            <img decoding="async" src={pic("studio")} alt="Asterlane Digital homepage" width={780} height={920} style={{ objectPosition: "top" }} />
            <div className="ea-orange-ui">
              <span className="ea-tag ea-redtag ea-t10">Web and social</span>
              <button type="button" className={"ea-like" + (liked ? " on" : "")} aria-pressed={liked} onClick={() => setLiked((l) => !l)}>
                <Svg d={ICON.heart} size={10} fill={liked ? "currentColor" : "none"} stroke={2} />
                Like
              </button>
              <div className="ea-by">
                <span className="ea-mono ea-mono-sm" aria-hidden="true">EJ</span>
                <span>
                  <b>Asterlane Digital</b>
                  <small>by Elena Jiménez Flores</small>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- project files: every project lives in the cabinet ---------- */}
      <section id="projects" className="ea-sec ea-files ea-rule" aria-label="All projects">
        <div className="ea-wrap">
          <div data-rv className="ea-files-head">
            <div>
              <p className="ea-eyebrow">
                <Words parts={["THE", ["ARCHIVE", "ea-bluew"]]} />
              </p>
              <h2 className="ea-h2">
                <Words parts={["Every project,", "\n", "on file."]} at={2} />
              </h2>
            </div>
            <p className="ea-small">
              <Words parts={["Pull a file to open it. Every site is live, so go take a look."]} at={4} />
            </p>
          </div>
          <div className="ea-cabinet" data-rv style={{ ["--n" as string]: PROJECTS.length } as CSSProperties}>
            {PROJECTS.map((p, i) => {
              const open = file === i
              return (
                <article key={p.id} className={"ea-file" + (open ? " ea-open" : "")} style={{ ["--bg" as string]: p.bg, ["--fg" as string]: p.fg, ["--i" as string]: i, zIndex: i + 1 } as CSSProperties}>
                  <button type="button" className="ea-file-tab" aria-expanded={open} aria-controls={"file-" + p.id} onClick={() => setFile(open ? -1 : i)}>
                    <span className="ea-file-no">{String(i + 1).padStart(2, "0")}</span>
                    <span className="ea-file-name">{p.name}</span>
                    <span className="ea-file-kind">{p.kind}</span>
                    <span className="ea-file-plus" aria-hidden="true">
                      <Svg d={open ? ICON.up : ICON.down} size={14} stroke={2} />
                    </span>
                  </button>
                  <div className="ea-file-body" id={"file-" + p.id} role="region" aria-label={p.name} {...({ inert: open ? undefined : "" } as object)}>
                    <div className="ea-file-inner">
                      <a className="ea-file-shot" href={p.url} target="_blank" rel="noopener noreferrer" aria-label={"Open " + p.host + " in a new tab"}>
                        <img decoding="async" src={pic(p.img)} alt={p.name + " homepage"} width={1400} height={560} loading="lazy" draggable={false} />
                      </a>
                      <div className="ea-file-info">
                        <p>{p.d}</p>
                        <dl>
                          {p.spec.map(([k, v]) => (
                            <div key={k}>
                              <dt>{k}</dt>
                              <dd>{v}</dd>
                            </div>
                          ))}
                        </dl>
                        <div className="ea-file-ctas">
                          <a className="ea-btn ea-file-go" href={p.url} target="_blank" rel="noopener noreferrer">
                            Visit {p.host} <Svg d={ICON.out} size={12} stroke={2} />
                          </a>
                          {p.study && (
                            <a className="ea-ghost ea-file-study" href={p.study}>
                              Read the case study
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ---------- things I've built: a phone you can actually tap ---------- */}
      <section id="built" className="ea-sec ea-built ea-rule" aria-label="Things I've built">
        <div className="ea-wrap">
          <div data-rv className="ea-files-head">
            <div>
              <p className="ea-eyebrow">
                <Words parts={["AFTER", ["HOURS", "ea-bluew"]]} />
              </p>
              <h2 className="ea-h2">
                <Words parts={["Things", "\n", "I've built."]} at={2} />
              </h2>
            </div>
            <p className="ea-small">
              <Words parts={["Apps and sites I make for fun. Tap the phone, it works."]} at={4} />
            </p>
          </div>
          <div className="ea-built-grid">
            <div className="ea-built-copy">
              <div className="ea-built-intro" data-rv>
                <h3>
                  {PLOT.name} <span>App</span>
                </h3>
                <p>{PLOT.blurb}</p>
                <p className="ea-built-meta">{PLOT.stack[0]}<br />{PLOT.stack[1]}</p>
                <a className="ea-btn" href={PLOT.url} target="_blank" rel="noopener noreferrer">
                  Open {PLOT.name} <Svg d={ICON.out} size={12} stroke={2} />
                </a>
              </div>
              <ol ref={builtSteps} className="ea-built-steps">
                {PLOT.screens.map((c, i) => (
                  <li key={c.k} data-i={i} className={scr === i ? "ea-on" : ""}>
                    <button type="button" onClick={() => goScr(i)} aria-pressed={scr === i}>
                      <span className="ea-built-no">{String(i + 1).padStart(2, "0")}</span>
                      <strong>{c.t}</strong>
                      <span>{c.d}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="ea-built-stick">
              <div className={"ea-dev" + (tapped ? " ea-tapped" : "")}>
                <div className="ea-dev-scr">
                  {PLOT.screens.map((c, i) => (
                    <div key={c.k} className={"ea-dev-page" + (scr === i ? " ea-on" : "")} aria-hidden={scr !== i}>
                      <img decoding="async" src={pic(c.k)} alt={PLOT.name + ": " + c.t} width={600} height={1299} loading="lazy" draggable={false} />
                      {c.hot.map(([x, y, w, h, to, label], n) => (
                        <button key={n} type="button" className="ea-hot" tabIndex={scr === i ? 0 : -1} aria-label={label} style={{ left: x + "%", top: y + "%", width: w + "%", height: h + "%" }} onClick={() => goScr(to)} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <p className="ea-built-hint" aria-hidden="true">
                <i /> Tap the tabs, the bell or a project
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- membership ---------- */}
      <section id="education" className="ea-sec ea-price ea-rule" aria-label="Education">
        <div className="ea-wrap ea-price-grid">
          <div data-rv>
            <span className="ea-eye">
              <Svg d={ICON.mail} size={15} />
            </span>
            <h2 className="ea-h3">
              <Words parts={["Education"]} />
            </h2>
            <p className="ea-small ea-wrapp">
              <Words parts={["Marketing by training, luxury by focus. I am completing an M.A. at SCAD and work fully in English and Spanish."]} at={1} />
            </p>
          </div>
          <div className="ea-plans" data-rv>
            <div className="ea-plan ea-p1">
              <small>Sagrado Corazón</small>
              <b>B.A.</b>
              <em>Marketing, Universidad del Sagrado Corazón</em>
            </div>
            <div className="ea-plan ea-p2">
              <small>SCAD</small>
              <span className="ea-pop-pill">In progress</span>
              <b>M.A.</b>
              <em>Luxury and Brand Management, Savannah College of Art and Design</em>
            </div>
            <div className="ea-plan ea-p3">
              <small>Certificates</small>
              <b>+3</b>
              <em>Google Project Management, Vogue College of Fashion and HubSpot Academy.</em>
            </div>
          </div>
        </div>
        <div id="certificates" className="ea-wrap ea-certs">
          <div data-rv className="ea-files-head">
            <div>
              <p className="ea-eyebrow">Certificates</p>
              <h3 className="ea-h3">
                <Words parts={["Signed, sealed, framed"]} />
              </h3>
            </div>
            <p className="ea-small">Open any certificate to see it full size.</p>
          </div>
          <ul className="ea-cert-row" data-rv>
            {CERTS.map((c, i) => (
              <li key={c.k} style={{ ["--i" as string]: i } as CSSProperties}>
                <button
                  type="button"
                  className="ea-mat"
                  aria-label={"View " + c.by + ", " + c.t + ", full size"}
                  onClick={(e) => { certBtn.current = e.currentTarget; setCert(i) }}
                >
                  <img src={pic(c.k + "-sm")} width={c.w} height={c.h} alt="" loading="lazy" decoding="async" />
                </button>
                <small>{c.by}</small>
                <b>{c.t}</b>
                <em>{c.d}</em>
                {c.url && (
                  <a className="ea-textlink ea-verify" href={c.url} target="_blank" rel="noopener noreferrer">Verify ↗</a>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- lime block + falling doodles ---------- */}
      <section ref={limeRef} className="ea-sec ea-lime-sec" aria-label="Highlights">
        <div className="ea-lime">
          <span className="ea-water" aria-hidden="true">
            EJF
          </span>
          <div ref={pile} className="ea-pilebox" aria-hidden="true">
            {DOODLES.map((d, i) => (
              <span key={i} ref={(el) => { balls.current[i] = el }} className="ea-ball">
                <Svg d={d} size={34} stroke={1.4} />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- meet + archive ---------- */}
      <section className="ea-sec ea-duo" aria-label="Get in touch">
        <div className="ea-wrap ea-duo-grid">
          <article className="ea-meet" data-rv>
            <span className="ea-mono ea-mono-xl" aria-hidden="true">EJ</span>
            <div>
              <Svg d={ICON.pen} size={14} />
              <h3 className="ea-h3">
                Let&apos;s talk
                <br />
                <span>about your store</span>
              </h3>
              <p className="ea-small">Shopify builds, SEO, email and launches. Write any time, in English or Spanish.</p>
              <a className="ea-btn ea-btn-w" href={mail}>
                Email me
              </a>
            </div>
          </article>
          <article className="ea-arch" data-rv>
            <img decoding="async" src={pic("billing0")} alt="Billing Control homepage" width={575} height={650} style={{ objectPosition: "top" }} />
            <div>
              <Svg d={ICON.spark} size={14} />
              <h3 className="ea-h3">
                Selected
                <br />
                websites
              </h3>
              <p className="ea-small">Merdulié, Billing Control, ACC Puerto Rico, MEKA Consulting, Asterlane Digital, Ingenio Billing and Kuates, each designed, coded and live.</p>
              <a className="ea-btn" href="#work">
                See the work
              </a>
            </div>
          </article>
        </div>
      </section>

      {/* ---------- footer ---------- */}
      <footer id="contact" className="ea-foot">
        <div className="ea-wrap ea-foot-grid">
          <div>
            <h2 className="ea-h4">
              Let&apos;s build something beautiful. <span className="ea-foot-dots" aria-hidden="true">•••</span>
            </h2>
            <p className="ea-small">Digital commerce lead and web developer based in Guaynabo, Puerto Rico. Write any time:</p>
            <a className="ea-mail" href={mail}>
              {email}
            </a>
            <div className="ea-socials">
              <a href={mail} aria-label="Email">
                <Svg d={ICON.mail} size={12} />
              </a>
            </div>
          </div>
          <ul>
            <li><a href="#work">Work</a></li>
            <li>
              <i className="ea-dot" /> <a href="#merdulie">Merdulié</a> <span className="ea-new">Case study</span>
            </li>
            <li><a href="#process">Process</a></li>
            <li><a href="#results">Behind the store</a></li>
            <li><a href="#built">Things I've built</a></li>
          </ul>
          <ul>
            <li><a href="#toolkit">Toolkit</a></li>
            <li><a href="#education">Education</a></li>
            <li><a href={mail}>Contact</a></li>
          </ul>
          <ul>
            <li>Guaynabo, Puerto Rico</li>
            <li>English and Spanish</li>
            <li>
              <a href="https://www.linkedin.com/in/elena-jimenez-77b0861bb" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
            </li>
          </ul>
          <p className="ea-copy">© 2026 Elena Jiménez Flores.</p>
        </div>
      </footer>

      {cert >= 0 && (
        <div
          className="ea-lb"
          role="dialog"
          aria-modal="true"
          aria-label={CERTS[cert].by + ", " + CERTS[cert].t}
          onClick={(e) => { if (e.target === e.currentTarget) setCert(-1) }}
        >
          <figure>
            <img src={pic(CERTS[cert].k)} width={CERTS[cert].w} height={CERTS[cert].h} alt={CERTS[cert].by + ", " + CERTS[cert].t + " certificate"} />
            <figcaption>
              <span>
                <small>{CERTS[cert].by} · {CERTS[cert].d}</small>
                <b>{CERTS[cert].t}</b>
              </span>
              {CERTS[cert].url && (
                <a className="ea-lb-verify" href={CERTS[cert].url} target="_blank" rel="noopener noreferrer">Verify ↗</a>
              )}
              <button ref={certClose} type="button" className="ea-lb-x" aria-label="Close" onClick={() => setCert(-1)}>
                <span aria-hidden="true">×</span>
              </button>
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  )
}

const EASE = "cubic-bezier(.22,1,.36,1)"

const CSS =
  ".ea-script{font-family:Bellarina,'Mrs Saint Delafield',cursive;font-weight:400;font-size:clamp(34px,3.6vw,52px);line-height:1;color:var(--red);letter-spacing:0;text-transform:none;display:block;margin-bottom:6px}" +
  ".ea-mono{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--ink);color:var(--bg);font-size:11px;font-weight:600;letter-spacing:.02em}" +
  ".ea-mono-sm{width:28px;height:28px;background:#fff;color:#48372F;font-size:10px}" +
  ".ea-mono-xl{position:absolute;left:26px;top:20px;width:auto;height:auto;background:none;color:rgba(255,255,255,.22);font-size:clamp(110px,14vw,200px);line-height:1;letter-spacing:-.06em;border-radius:0}" +
  ".ea-tool{width:auto!important;height:clamp(44px,4.6vw,60px)!important;padding:0 clamp(16px,1.8vw,26px);display:inline-flex;align-items:center;font-size:clamp(14px,1.3vw,18px);font-weight:500;white-space:nowrap;background:var(--card);color:var(--ink);border-radius:999px!important}" +
  ".ea-tool1{background:#6D6943;color:#fff}.ea-tool2{background:#C8A1B1;color:#48372F}.ea-tool3{background:#48372F;color:#fff}" +
  ".ea-market .ea-rail-track{--cw:clamp(112px,10.5vw,150px)}.ea-fits .ea-arc-arrows,.ea-fits .ea-progress{visibility:hidden}.ea-fits .ea-rail{cursor:default}" +
  ".ea-arc .ea-res{display:grid;place-items:center;border-radius:50%;padding:14px;text-align:center}" +
  ".ea-res b{font-size:clamp(14px,1.25vw,17px);line-height:1.15;font-weight:500;letter-spacing:-.01em}" +
  ".ea-phone-list{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:7px}.ea-phone-list li{font-size:clamp(14px,1.25vw,17px);font-weight:500;letter-spacing:-.01em;color:#F4F3EE}.ea-phone-list li:nth-child(even){color:#C8A1B1}" +
  ".ea-phone small{max-width:200px;line-height:1.5}" +
  ".ea-watch{pointer-events:none;white-space:nowrap;max-width:calc(100% - 120px);overflow:hidden;text-overflow:ellipsis}" +
  ".ea-plan em{line-height:1.4}" +
  "@media (min-width:768px){.ea-t1,.ea-t2{margin-top:58px}}" +
  ".ea-root{--bg:#F4F3EE;--ink:#48372F;--mute:#7A6A60;--soft:#C9BFB4;--card:#FBFAF6;--line:#DED8CC;--foot:#ECE9E0;--red:#6D6943;--blue:#6D6943;--mint:#DCD8C3;--purple:#C8A1B1;--lime:#6D6943;--orange:#48372F;--pink:#C8A1B1;" +
  "position:relative;width:100%;overflow:clip;background:var(--bg);color:var(--ink);font-family:'Gill Sans','Gill Sans MT','Gill Sans Nova',Cabin,'Trebuchet MS',sans-serif;font-weight:400;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;letter-spacing:-.01em;line-height:1.4;transition:background-color .4s ease,color .4s ease}" +
  ".dark .ea-root,.ea-root.ea-dark{--bg:#221A16;--ink:#F4F3EE;--mute:#B5A89D;--soft:#5E4E45;--card:#2E2420;--line:#3D302A;--foot:#1B1411;--red:#C9C59A;--blue:#C9C59A}" +
  ".ea-root *,.ea-root *::before,.ea-root *::after{box-sizing:border-box}" +
  ".ea-root img{max-width:none}" +
  ".ea-root :where(img){display:block;user-select:none;-webkit-user-drag:none}" +
  ".ea-root :where(a){color:inherit;text-decoration:none}" +
  ".ea-root :where(button){font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}" +
  ".ea-root :where(h1,h2,h3,h4,p,ul,figure){margin:0;padding:0}" +
  ".ea-root :where(ul){list-style:none}" +
  ".ea-wrap{width:100%;max-width:1440px;margin:0 auto;padding:0 clamp(20px,7.1vw,102px)}" +
  // nav
  ".ea-nav{position:sticky;top:0;z-index:40;height:110px;margin-bottom:-110px;display:flex;align-items:center;gap:24px;padding:30px clamp(20px,5.6vw,80px) 0;pointer-events:none}" +
  ".ea-nav>*{pointer-events:auto}" +
  ".ea-nav::before{content:'';position:absolute;left:0;right:0;top:0;bottom:12px;z-index:-1;background:rgba(244,243,238,.84);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:0 1px 0 var(--line);opacity:0;transition:opacity .35s ease}" +
  ".dark .ea-nav::before,.ea-dark .ea-nav::before{background:rgba(34,26,22,.82)}" +
  ".ea-nav.ea-solid::before{opacity:1}" +
  ".ea-brand{display:inline-flex;align-items:center;gap:12px;font-size:14px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;margin-right:auto}.ea-brand small{display:block;font-size:9px;font-weight:500;letter-spacing:.22em;color:var(--mute);margin-top:3px}" +
  ".ea-logo{display:grid;place-items:center;color:var(--bg)}" +
  ".ea-links{display:flex;align-items:center;gap:clamp(18px,2.4vw,34px);font-size:13px;font-weight:500}" +
  ".ea-link{position:relative;text-transform:uppercase;letter-spacing:.1em;font-size:12px;font-weight:500;display:inline-flex;align-items:center;gap:6px;padding:4px 0}" +
  ".ea-link::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:currentColor;transform:scaleX(0);transform-origin:100% 50%;transition:transform .45s " + EASE + "}" +
  ".ea-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 2px var(--ink),inset 0 0 0 3px var(--bg)}" +
  ".ea-tools{display:flex;gap:8px;margin-left:clamp(12px,3vw,48px)}" +
  ".ea-round{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#48372F;color:#F4F3EE;box-shadow:0 1px 0 var(--line);transition:transform .3s " + EASE + "}" +
  ".ea-burger{border:0;cursor:pointer;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;padding:0}" +
  ".ea-burger i{display:block;width:14px;height:1.5px;border-radius:2px;background:currentColor;transition:transform .35s " + EASE + ",opacity .2s ease}" +
  ".ea-burger.ea-open i:nth-child(1){transform:translateY(4.5px) rotate(45deg)}.ea-burger.ea-open i:nth-child(2){opacity:0}.ea-burger.ea-open i:nth-child(3){transform:translateY(-4.5px) rotate(-45deg)}" +
  ".ea-menu{position:absolute;top:calc(100% - 4px);right:clamp(20px,5.6vw,80px);width:min(300px,calc(100vw - 40px));max-height:calc(100svh - 130px);overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px 10px 10px;box-shadow:0 24px 60px -24px rgba(72,55,47,.35);opacity:0;visibility:hidden;transform:translateY(-8px) scale(.98);transform-origin:100% 0;transition:opacity .25s ease,transform .35s " + EASE + ",visibility 0s .35s}" +
  ".ea-menu.ea-open{opacity:1;visibility:visible;transform:none;transition:opacity .25s ease,transform .35s " + EASE + ",visibility 0s}" +
  ".ea-menu-k{font-size:10px;letter-spacing:.22em;text-transform:uppercase;font-weight:600;color:var(--mute);padding:0 12px 8px}" +
  ".ea-menu ol{list-style:none;margin:0;padding:0}" +
  ".ea-menu li{opacity:0;transform:translateY(6px);transition:opacity .3s ease,transform .4s " + EASE + "}.ea-menu.ea-open li{opacity:1;transform:none;transition-delay:calc(var(--i) * 25ms)}" +
  ".ea-menu a{display:flex;align-items:baseline;gap:14px;padding:10px 12px;border-radius:10px;font-size:17px;color:var(--ink);transition:background .2s ease}" +
  ".ea-menu a span{font-size:10px;letter-spacing:.14em;font-weight:600;color:var(--red);font-variant-numeric:tabular-nums}" +
  ".ea-menu a:hover,.ea-menu a:focus-visible{background:#F1ECE4;outline:none}" +
  // shared type
  ".ea-h1{font-size:clamp(40px,5.7vw,84px);line-height:1.02;letter-spacing:-.015em;font-weight:300;text-align:center}" +
  ".ea-h2{font-size:clamp(34px,4.6vw,66px);line-height:1.08;letter-spacing:-.01em;font-weight:300}" +
  ".ea-h2.ea-big{font-size:clamp(36px,4.85vw,70px)}" +
  ".ea-h2.ea-mid{font-size:clamp(28px,3vw,44px)}" +
  ".ea-h3{font-size:clamp(26px,2.65vw,38px);line-height:1.1;letter-spacing:-.035em;font-weight:500}" +
  ".ea-h4{font-size:17px;line-height:1.25;letter-spacing:-.02em;font-weight:600}" +
  ".ea-center{text-align:center}" +
  ".ea-eyebrow{font-size:12px;letter-spacing:.12em;font-weight:600;color:var(--red);text-transform:uppercase;margin-bottom:16px}" +
  ".ea-body{font-size:15px;line-height:1.6}" +
  ".ea-small{font-size:12.5px;line-height:1.6;color:var(--mute)}" +
  ".ea-red{color:var(--red)}" +
  ".ea-grey{color:var(--mute)}" +
  ".ea-bluew{color:var(--blue)}" +
  ".ea-purplew{color:var(--red)}" +
  ".ea-orangew{color:var(--red)}" +
  // word reveal
  ".ea-w{display:inline-block;opacity:0;filter:blur(8px);transform:translate3d(0,.25em,0);transition:opacity .7s " + EASE + ",filter .7s " + EASE + ",transform .7s " + EASE + ";transition-delay:calc(var(--i) * 70ms)}" +
  ".ea-in .ea-w{opacity:1;filter:blur(0);transform:none}" +
  ".ea-late{opacity:0;transform:translate3d(0,14px,0);transition:opacity .7s " + EASE + " .55s,transform .7s " + EASE + " .55s}" +
  ".ea-in .ea-late,.ea-in.ea-late{opacity:1;transform:none}" +
  ".ea-fade{opacity:0;transform:translate3d(0,14px,0);transition:opacity .8s " + EASE + " var(--d),transform .8s " + EASE + " var(--d)}" +
  ".ea-in .ea-fade{opacity:1;transform:none}" +
  // buttons, tags
  ".ea-btns{display:flex;align-items:center;gap:22px}" +
  ".ea-btn{display:inline-flex;align-items:center;height:44px;padding:0 24px;border-radius:4px;background:var(--ink);color:var(--bg);font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap;transition:transform .35s " + EASE + ",box-shadow .35s " + EASE + "}" +
  ".ea-btn-w{background:#48372F;color:#F4F3EE}" +
  ".ea-ghost,.ea-textlink{font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--red);position:relative}" +
  ".ea-ghost::after,.ea-textlink::after{content:'';position:absolute;left:0;right:0;bottom:-3px;height:1px;background:currentColor;transform:scaleX(0);transform-origin:100% 50%;transition:transform .45s " + EASE + "}" +
  ".ea-tag{position:absolute;z-index:30;display:inline-flex;align-items:center;height:30px;padding:0 13px;border-radius:4px;font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;white-space:nowrap;opacity:0;transform:translate3d(0,8px,0) scale(.6) rotate(var(--r,0deg));transition:opacity .45s " + EASE + ",transform .6s cubic-bezier(.34,1.56,.64,1);pointer-events:none}" +
  ".ea-tag::after{content:'';position:absolute;left:50%;bottom:-5px;width:10px;height:10px;margin-left:-5px;background:inherit;transform:rotate(45deg);border-radius:2px;z-index:-1}" +
  ".ea-blue{background:#6D6943;color:#fff}" +
  ".ea-mint{background:#C8A1B1;color:#48372F}" +
  ".ea-redtag{background:#6D6943;color:#fff}" +
  ".ea-ink{background:#48372F;color:#fff}" +
  ".ea-orange{background:#C8A1B1;color:#48372F}" +
  ".ea-pop.ea-tag{position:absolute}" +
  ".ea-in .ea-pop,.ea-tags1 .ea-t1,.ea-tags1 .ea-t2,.ea-tags2 .ea-t3,.ea-tags2 .ea-t4{opacity:1;transform:translate3d(0,0,0) scale(1) rotate(var(--r,0deg))}" +
  // pinned stages
  ".ea-stage{position:relative}" +
  ".ea-pin{position:sticky;top:0;overflow-x:clip;overflow-y:visible;min-height:520px}" +
  ".ea-deck{position:absolute;inset:0;pointer-events:none}" +
  ".ea-card{position:absolute;left:0;top:0;border-radius:16px;overflow:hidden;background:var(--card);box-shadow:0 30px 50px -28px rgba(72,55,47,.27),0 2px 6px rgba(72,55,47,.05);will-change:transform;backface-visibility:hidden;opacity:0}" +
  ".ea-ready .ea-card{opacity:1}" +
  ".ea-card img{width:100%;height:100%;object-fit:cover}" +
  ".ea-c1{width:260px;height:282px}" +
  ".ea-c2{width:230px;height:230px;border-radius:14px}" +
  ".ea-hero{position:absolute;left:0;right:0;top:clamp(96px,15vh,140px);display:flex;flex-direction:column;align-items:center;z-index:2;will-change:transform}" +
  ".ea-hero-foot{position:absolute;top:calc(80vh - clamp(120px,20.5vh,180px));left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center;padding:0 20px}" +
  ".ea-hero-foot p{font-size:13px;color:var(--ink)!important;max-width:420px;color:var(--mute)}" +
  ".ea-t1{left:calc(50% - clamp(160px,25vw,360px));top:calc(clamp(120px,20.5vh,180px) + clamp(118px,16.5vh,152px));--r:-6deg}" +
  ".ea-t2{left:calc(50% + clamp(120px,24vw,350px));top:calc(clamp(120px,20.5vh,180px) + clamp(120px,17vh,160px));--r:8deg}" +
  ".ea-show{position:absolute;left:clamp(20px,7.1vw,102px);top:clamp(96px,13vh,112px);max-width:min(620px,92vw);z-index:2}" +
  ".ea-show .ea-btns{margin-top:clamp(22px,8vh,80px)}" +
  ".ea-wrapp{max-width:280px;margin-top:22px}" +
  ".ea-t3{left:calc(47% - 100px);top:calc(53% - 40px + var(--sdy,0px));--r:-4deg}" +
  ".ea-t4{left:calc(78%);top:calc(58% + var(--sdy,0px));--r:5deg}" +
  ".ea-updown{position:absolute;right:clamp(20px,6.2vw,90px);top:48%;display:flex;flex-direction:column;gap:6px;color:var(--mute);z-index:2}" +
  // gateway
  ".ea-sec{position:relative}.ea-rule{position:relative}.ea-rule::before{content:'';position:absolute;top:0;left:clamp(20px,7.1vw,102px);right:clamp(20px,7.1vw,102px);max-width:1236px;margin:0 auto;height:1px;background:var(--line);z-index:3}" +
  ".ea-gate{position:relative;padding:clamp(64px,9vh,96px) 0 0}" +
  ".ea-gate-head{position:relative;margin-bottom:28px}" +
  ".ea-t5{right:9%;bottom:6px;--r:9deg}" +
  ".ea-banner{position:relative;height:clamp(300px,36vw,520px);border-radius:16px;overflow:hidden;background:#6D6943;opacity:0;transform:translate3d(0,40px,0);transition:opacity .9s " + EASE + ",transform .9s " + EASE + "}" +
  ".ea-banner.ea-in{opacity:1;transform:none}" +
  ".ea-banner img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% 30%;opacity:0;transform:scale(1.04);transition:opacity .8s ease,transform 1.4s " + EASE + "}" +
  ".ea-banner img.on{opacity:1;transform:none}" +
  ".ea-switch{position:absolute;left:24px;top:24px;display:flex;flex-direction:column;gap:6px}" +
  ".ea-switch i{width:34px;height:34px;border-radius:10px;background:#fff}" +
  ".ea-switch i+i{background:#48372F}" +
  ".ea-more{position:absolute;right:22px;top:16px;color:#fff;opacity:.8}" +
  ".ea-watch{position:absolute;left:24px;bottom:22px;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 16px;border-radius:999px;background:#48372F;color:#F4F3EE;font-size:12.5px;font-weight:500}" +
  ".ea-arrows{position:absolute;right:22px;bottom:20px;display:flex;gap:6px}" +
  ".ea-arrows button{width:36px;height:36px;border-radius:50%;background:#48372F;color:#F4F3EE;display:grid;place-items:center;transition:transform .3s " + EASE + "}" +
  // trusted
  ".ea-trust{padding:clamp(48px,7vh,72px) 0 clamp(32px,5vh,48px)}" +
  ".ea-trust-head{display:flex;justify-content:space-between;align-items:flex-end;gap:20px}" +
  ".ea-trust-head .ea-small{margin-top:10px}" +
  ".ea-mini-arrows{display:flex;gap:12px;color:var(--mute)}" +
  ".ea-mini-arrows button:disabled{opacity:.3;cursor:default}" +
  ".ea-logos{margin-top:clamp(36px,6vh,60px);overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}" +
  ".ea-logos-track{display:flex;width:max-content;animation:ea-marq 28s linear infinite}" +
  ".ea-logo-item{display:inline-flex;align-items:center;gap:8px;padding:0 clamp(28px,3.4vw,50px);font-size:clamp(17px,1.6vw,23px);font-weight:600;letter-spacing:-.02em;color:var(--mute);opacity:.7;white-space:nowrap}" +
  "@keyframes ea-marq{to{transform:translate3d(-50%,0,0)}}" +
  // whether
  ".ea-whether{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 20px;z-index:1}" +
  ".ea-ink-text{font-size:clamp(26px,3.9vw,56px);line-height:1.2;letter-spacing:-.04em;font-weight:500;text-align:center;max-width:1240px;margin-top:16vh}" +
  ".ea-sw{opacity:.18;transition:opacity .15s linear}" +
  ".ea-mintw{color:#6D6943}" +
  ".ea-chip{display:inline-block;vertical-align:-.12em;width:.85em;height:.85em;border-radius:.2em;overflow:hidden}" +
  ".ea-chip img{width:100%;height:100%;object-fit:cover}" +
  ".ea-iconrow{display:flex;gap:10px;margin-top:5vh;color:var(--ink)}" +
  ".ea-iconrow svg{width:22px;height:22px;padding:4px;border-radius:6px;background:var(--card)}" +
  ".ea-t6{left:14%;top:37%;--r:-5deg;opacity:1;transform:rotate(var(--r))}" +
  ".ea-t7{left:82%;top:38%;--r:7deg;opacity:1;transform:rotate(var(--r))}" +
  ".ea-t8{left:62%;top:44%;--r:-6deg}" +
  ".ea-doodled .ea-t8{opacity:0}" +
  ".ea-pin:not(.ea-doodled) .ea-t8{opacity:0}" +
  ".ea-info{width:230px;height:280px;padding:22px 20px;display:flex;flex-direction:column;gap:6px;background:var(--card);color:var(--ink)}" +
  ".ea-info b{font-size:15px;line-height:1.15;font-weight:600;letter-spacing:-.02em}" +
  ".ea-info small{font-size:10px;color:var(--mute)}" +
  ".ea-info p{margin-top:auto;font-size:11.5px;line-height:1.5;color:var(--mute)}" +
  ".ea-info-dot{position:absolute;right:18px;top:18px;width:22px;height:22px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 6px var(--ink),inset 0 0 0 8px var(--card)}" +
  ".ea-folder{position:absolute;opacity:0;border-radius:16px;z-index:0;background:var(--card);box-shadow:0 30px 60px -40px rgba(72,55,47,.21)}" +
  ".ea-folder-tab{position:absolute;left:0;top:0;right:0;height:56px;display:flex;justify-content:space-between;align-items:center;padding:0 16px 0 22px;font-size:clamp(14px,1.35vw,19px);font-weight:500;color:var(--ink)}" +
  ".ea-folder-tab b{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:999px;background:var(--card);font-size:10px;font-weight:500}" +
  ".ea-folder-bar{position:absolute;left:0;right:0;top:58px;height:64px;background:#48372F;color:#fff;border-radius:14px 14px 0 0;clip-path:polygon(0 0,62% 0,68% 42%,100% 42%,100% 100%,0 100%);padding:16px 22px;font-size:clamp(14px,1.35vw,19px);font-weight:500}" +
  ".ea-vision{position:absolute;left:clamp(20px,7.1vw,102px);top:clamp(140px,19vh,170px);max-width:min(560px,88vw);z-index:2}" +
  ".ea-eye{display:inline-grid;place-items:center;margin-bottom:12px}" +
  ".ea-wrapv{margin-top:12px;max-width:340px}" +
  ".ea-textlink{display:inline-block;margin-top:22px}" +
  ".ea-doodles{position:absolute;left:clamp(30px,6vw,90px);top:62%;width:min(420px,60vw);height:30%;z-index:1}" +
  ".ea-doodle{position:absolute;color:var(--ink);opacity:0;transform:scale(.3) rotate(-30deg);transition:opacity .5s " + EASE + ",transform .7s cubic-bezier(.34,1.56,.64,1);transition-delay:calc(var(--i) * 60ms)}" +
  ".ea-doodled .ea-doodle{opacity:1;transform:none}" +
  ".ea-doodle:nth-child(1){left:20%;top:0}.ea-doodle:nth-child(2){left:0;top:38%}.ea-doodle:nth-child(3){left:17%;top:36%}.ea-doodle:nth-child(4){left:36%;top:42%}.ea-doodle:nth-child(5){left:61%;top:40%}" +
  ".ea-doodle:nth-child(6){left:4%;top:76%}.ea-doodle:nth-child(7){left:22%;top:78%}.ea-doodle:nth-child(8){left:44%;top:80%}.ea-doodle:nth-child(9){left:66%;top:6%}" +
  // bands
  ".ea-bands{position:relative;padding:clamp(40px,6vh,64px) 0;overflow:hidden}" +
  ".ea-band{display:flex;overflow-x:auto;overflow-y:hidden;padding:30px 0;margin:-30px 0;scrollbar-width:none;-ms-overflow-style:none;cursor:grab;touch-action:pan-x pan-y;overscroll-behavior-x:contain;outline:none}.ea-band::-webkit-scrollbar{display:none}.ea-band.ea-grabbing{cursor:grabbing;user-select:none}.ea-band:focus-visible{box-shadow:inset 0 0 0 2px var(--purple)}.ea-band>*{margin-right:clamp(14px,2.2vw,32px)}" +
  ".ea-av{width:clamp(56px,6.1vw,88px);height:clamp(56px,6.1vw,88px);border-radius:14px;overflow:hidden;flex:none;transform:translate3d(0,var(--y),0);box-shadow:0 10px 24px -14px rgba(72,55,47,.24)}" +
  ".ea-av img{width:100%;height:100%;object-fit:cover}" +
  ".ea-bands-mid{display:flex;flex-direction:column;align-items:center;gap:14px;padding:clamp(36px,5vh,56px) 20px}" +
  ".ea-bands-mid .ea-small{max-width:300px}" +
  ".ea-spark{color:var(--ink)}" +
  // story
  ".ea-story{padding:clamp(56px,7vh,80px) 0 clamp(40px,5vh,56px)}" +
  ".ea-center-head{display:flex;flex-direction:column;align-items:center;margin-bottom:clamp(40px,8vh,90px)}" +
  ".ea-bento{display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:1116px;margin:0 auto}" +
  ".ea-col{display:flex;flex-direction:column;gap:16px}" +
  ".ea-col-r{padding-top:clamp(0px,6vw,85px)}" +
  ".ea-bcard{position:relative;border-radius:16px;background:var(--card);padding:22px;display:flex;flex-direction:column;gap:8px;opacity:0;transform:translate3d(0,50px,0);transition:opacity .9s " + EASE + ",transform .9s " + EASE + "}" +
  ".ea-bcard.ea-in{opacity:1;transform:none}" +
  ".ea-bcard .ea-chipbtn{align-self:flex-start;margin-top:6px;height:24px;padding:0 10px;border-radius:999px;border:1px solid var(--line);display:inline-flex;align-items:center;font-size:10.5px}" +
  ".ea-label{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:500}" +
  ".ea-b1 .ea-pile{position:relative;height:clamp(220px,22vw,300px);margin:6px 0 10px}" +
  ".ea-pile img{position:absolute;left:50%;top:50%;width:clamp(130px,13vw,190px);height:clamp(130px,13vw,190px);object-fit:cover;border-radius:12px;box-shadow:0 20px 34px -20px rgba(72,55,47,.30);transition:transform .7s " + EASE + "}" +
  ".ea-pile img:nth-child(1){transform:translate(-62%,-46%) rotate(-12deg)}" +
  ".ea-pile img:nth-child(2){transform:translate(-50%,-52%) rotate(-3deg)}" +
  ".ea-pile img:nth-child(3){transform:translate(-36%,-56%) rotate(8deg)}" +
  ".ea-t9{left:62%;top:8%;--r:6deg}" +
  ".ea-b1.ea-in .ea-t9{opacity:1;transform:rotate(var(--r));transition-delay:.5s}" +
  ".ea-photo{position:relative;height:clamp(180px,21vw,300px);margin:-22px -22px 10px;border-radius:16px;overflow:hidden}" +
  ".ea-photo img{width:100%;height:100%;object-fit:cover;transition:transform 1.2s " + EASE + "}" +
  ".ea-blueph{background:#6D6943}" +
  ".ea-phone-wrap{min-height:clamp(320px,33vw,470px);align-items:center;justify-content:center;background:transparent}" +
  ".ea-pen{position:absolute;right:16px;top:16px;width:28px;height:28px;border-radius:50%;background:var(--ink);color:var(--bg);display:grid;place-items:center}" +
  ".ea-phone{width:clamp(190px,19vw,270px);aspect-ratio:3/4;border-radius:22px;background:#48372F;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:20px;box-shadow:0 30px 60px -30px rgba(72,55,47,.36)}" +
  ".ea-phone b{font-size:clamp(15px,1.4vw,19px);font-weight:600;letter-spacing:-.02em}" +
  ".ea-phone em{font-style:normal;font-size:12px;color:rgba(255,255,255,.35)}" +
  ".ea-phone small{font-size:9px;color:rgba(255,255,255,.4);letter-spacing:.1em;text-transform:uppercase}" +
  // archive carousel
  ".ea-market{padding:clamp(56px,7vh,80px) 0 clamp(48px,6vh,64px)}" +
  ".ea-market-grid{display:grid;grid-template-columns:minmax(0,.27fr) minmax(0,.73fr);gap:24px;align-items:start}" +
  ".ea-market-head{grid-column:1/-1}" +
  ".ea-wrapm{max-width:250px;margin-top:16px}" +
  ".ea-arc-arrows{margin-top:24px;gap:8px}.ea-arc-arrows button{width:36px;height:36px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--ink);transition:background .3s " + EASE + ",color .3s " + EASE + "}.ea-arc-arrows button:not(:disabled):hover{background:var(--ink);color:#F4F3EE}" +
  ".ea-market-right{grid-column:1/-1;margin-top:4px;position:relative;opacity:0;transition:opacity .8s " + EASE + "}" +
  ".ea-market-right.ea-in{opacity:1}" +
  ".ea-market-head{display:grid;grid-template-columns:minmax(0,1fr);}" +
  ".ea-viewall{position:absolute;right:0;top:-44px;height:24px;padding:0 16px;border-radius:999px;background:var(--purple);color:#48372F;font-size:10.5px;font-weight:500;display:inline-flex;align-items:center}" +
  ".ea-market-grid>*{min-width:0}.ea-rail{overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;cursor:grab;min-width:0;max-width:100%}.ea-rail::-webkit-scrollbar{display:none}.ea-rail.ea-dragging{cursor:grabbing;scroll-snap-type:none;user-select:none}.ea-rail.ea-dragging .ea-arc{pointer-events:none}" +
  ".ea-rail-track{display:flex;gap:16px;width:max-content;--cw:clamp(180px,17vw,240px)}" + EASE + ";--cw:clamp(140px,15.3vw,220px)}" +
  ".ea-arc{flex:none;width:var(--cw);scroll-snap-align:start}" +
  ".ea-arc div{width:var(--cw);height:var(--cw);border-radius:12px;overflow:hidden;opacity:0;filter:blur(10px);transform:scale(.94);transition:opacity .8s " + EASE + ",filter .8s " + EASE + ",transform .8s " + EASE + ";transition-delay:calc(var(--i) * 90ms)}" +
  ".ea-in .ea-arc div{opacity:1;filter:blur(0);transform:none}" +
  ".ea-arc img{width:100%;height:100%;object-fit:cover;transition:transform .8s " + EASE + "}" +
  ".ea-arc figcaption{margin-top:10px;font-size:12px;font-weight:600;letter-spacing:-.01em}" +
  ".ea-progress{position:relative;height:2px;margin-top:22px;width:min(100%,320px);background:var(--line);border-radius:2px;overflow:hidden}" +
  ".ea-progress i{position:absolute;left:0;top:0;height:2px;width:calc(var(--vis,1) * 100%);background:var(--ink);transform:translate3d(calc(var(--sp,0) * (1 / var(--vis,1) - 1) * 100%),0,0);transition:transform .15s linear}" + EASE + "}" +
  ".ea-visit{margin-top:22px;display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 16px;border-radius:999px;border:1px solid var(--ink);color:var(--ink);font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;transition:background .35s " + EASE + ",color .35s " + EASE + "}.ea-visit:hover{background:var(--ink);color:var(--bg)}" +
  "a.ea-watch{pointer-events:auto;cursor:pointer;transition:transform .35s " + EASE + "}a.ea-watch:hover{transform:translate3d(0,-2px,0)}" +
  ".ea-built{padding:clamp(56px,7vh,80px) 0 clamp(24px,4vh,48px)}" +
  ".ea-built-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,6vw,96px);align-items:start}" +
  ".ea-built-intro{max-width:440px;padding-bottom:8vh}.ea-built-intro h3{font-size:clamp(28px,3vw,40px);font-weight:300;line-height:1.1;margin-bottom:14px}.ea-built-intro h3 span{font-size:11px;letter-spacing:.14em;font-weight:600;text-transform:uppercase;color:var(--red);vertical-align:middle;margin-left:8px;padding:5px 9px;border:1px solid var(--line);border-radius:999px}" +
  ".ea-built-intro p{font-size:15px;line-height:1.6;color:var(--mute);margin-bottom:12px}.ea-built-intro .ea-built-meta{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:var(--ink);margin-bottom:24px}.ea-built-intro .ea-btn svg{margin-left:8px}" +
  ".ea-built-steps{list-style:none;margin:0;padding:0 0 20svh}.ea-built-steps li{min-height:62svh;display:flex;align-items:center}" +
  ".ea-built-steps button{display:grid;grid-template-columns:40px 1fr;gap:6px 14px;text-align:left;max-width:420px;padding:18px 0;background:none;border:0;color:inherit;font:inherit;cursor:pointer;opacity:.32;transition:opacity .45s " + EASE + "}" +
  ".ea-built-steps li.ea-on button,.ea-built-steps button:hover{opacity:1}" +
  ".ea-built-no{grid-row:span 2;font-size:12px;font-weight:600;letter-spacing:.1em;color:var(--red);padding-top:6px}" +
  ".ea-built-steps strong{font-size:clamp(20px,2vw,28px);font-weight:400;line-height:1.2}.ea-built-steps button>span:last-child{font-size:14px;line-height:1.6;color:var(--mute)}" +
  ".ea-built-stick{position:sticky;top:0;height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:96px 0 24px}" +
  ".ea-dev{--pw:min(300px,calc((100svh - 190px) * .45));width:var(--pw);padding:9px;border-radius:calc(var(--pw) * .15);background:var(--ink);box-shadow:0 30px 60px -24px rgba(72,55,47,.45),inset 0 0 0 1px rgba(255,255,255,.08)}" +
  ".ea-dev-scr{position:relative;aspect-ratio:600/1299;border-radius:calc(var(--pw) * .125);overflow:hidden;background:#FBFAF6}" +
  ".ea-dev-page{position:absolute;inset:0;opacity:0;visibility:hidden;transform:scale(1.03);transition:opacity .45s " + EASE + ",transform .55s " + EASE + ",visibility 0s .45s}" +
  ".ea-dev-page.ea-on{opacity:1;visibility:visible;transform:none;transition:opacity .45s " + EASE + ",transform .55s " + EASE + ",visibility 0s}" +
  ".ea-dev-page img{width:100%;height:100%;display:block;object-fit:cover}" +
  ".ea-hot{position:absolute;background:none;border:0;padding:0;cursor:pointer;border-radius:14px;-webkit-tap-highlight-color:transparent}" +
  ".ea-hot:focus-visible{outline:2px solid var(--purple);outline-offset:-2px}" +
  ".ea-hot::after{content:'';position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--purple);opacity:.9;animation:eaPing 1.8s ease-out infinite}" +
  ".ea-tapped .ea-hot::after{display:none}" +
  "@keyframes eaPing{0%{transform:scale(.6);opacity:.9}70%{transform:scale(2.6);opacity:0}100%{opacity:0}}" +
  ".ea-built-hint{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;font-weight:600;color:var(--mute)}.ea-built-hint i{width:8px;height:8px;border-radius:50%;background:var(--purple)}" +
  ".ea-files{padding:clamp(56px,7vh,80px) 0 clamp(48px,6vh,72px)}" +
  ".ea-files-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:clamp(40px,5vh,56px)}.ea-files-head .ea-small{max-width:280px}" +
  ".ea-cabinet{position:relative;display:flex;flex-direction:column}" +
  ".ea-file{position:relative;margin-top:-14px;background:var(--bg);color:var(--fg);border-radius:0 18px 18px 18px;box-shadow:0 -10px 24px -18px rgba(72,55,47,.35);transition:transform .7s " + EASE + ",box-shadow .7s " + EASE + "}" +
  ".ea-file:first-child{margin-top:0}" +
  ".ea-file:not(.ea-open):hover{transform:translate3d(0,-8px,0)}" +
  ".ea-file.ea-open{transform:translate3d(0,-6px,0);box-shadow:0 -14px 30px -18px rgba(72,55,47,.4),0 30px 60px -40px rgba(72,55,47,.45)}" +
  ".ea-file::before{content:'';position:absolute;top:-18px;left:calc(var(--i) * (100% - min(190px,30%)) / (var(--n) - 1));width:min(190px,30%);height:30px;background:var(--bg);border-radius:12px 14px 0 0;clip-path:polygon(0 0,86% 0,100% 100%,0 100%)}" +
  ".ea-file-tab{position:relative;width:100%;display:grid;grid-template-columns:44px minmax(0,auto) 1fr 32px;align-items:center;gap:16px;padding:22px clamp(18px,2.6vw,36px) 30px;text-align:left;color:inherit;cursor:pointer;background:none;border:0;font:inherit}" +
  ".ea-file-no{font-size:12px;font-weight:600;letter-spacing:.12em;opacity:.6}" +
  ".ea-file-name{font-size:clamp(22px,2.4vw,34px);font-weight:300;letter-spacing:-.01em;line-height:1.1}" +
  ".ea-file-kind{font-size:12.5px;opacity:.7;justify-self:end;text-align:right}" +
  ".ea-file-plus{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:1px solid currentColor;opacity:.75;transition:transform .5s " + EASE + ",opacity .3s}" +
  ".ea-file-tab:hover .ea-file-plus{opacity:1;transform:scale(1.08)}" +
  ".ea-file-body{display:grid;grid-template-rows:0fr;transition:grid-template-rows .75s " + EASE + "}" +
  ".ea-file.ea-open .ea-file-body{grid-template-rows:1fr}" +
  ".ea-file-inner{min-height:0;overflow:hidden;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:clamp(20px,3vw,44px);padding:0 clamp(18px,2.6vw,36px);opacity:0;transform:translate3d(0,24px,0);transition:opacity .5s " + EASE + ",transform .75s " + EASE + ",padding .75s " + EASE + "}" +
  ".ea-file.ea-open .ea-file-inner{opacity:1;transform:none;padding-bottom:clamp(40px,4.4vw,56px);transition-delay:.12s}" +
  ".ea-file-shot{display:block;border-radius:12px;overflow:hidden;aspect-ratio:16/10;background:rgba(72,55,47,.08);box-shadow:0 20px 40px -26px rgba(72,55,47,.5)}" +
  ".ea-file-shot img{width:100%;height:100%;object-fit:cover;object-position:50% 0;transition:transform 1.2s " + EASE + "}" +
  ".ea-file-shot:hover img{transform:scale(1.04)}" +
  ".ea-file-info{display:flex;flex-direction:column;gap:18px;align-self:center}" +
  ".ea-file-info p{font-size:clamp(14px,1.15vw,16px);line-height:1.6}" +
  ".ea-file-info dl{display:grid;border-top:1px solid color-mix(in srgb,currentColor 22%,transparent)}" +
  ".ea-file-info dl div{display:grid;grid-template-columns:110px 1fr;gap:12px;padding:10px 0;border-bottom:1px solid color-mix(in srgb,currentColor 22%,transparent);font-size:12.5px}" +
  ".ea-file-info dt{opacity:.6;letter-spacing:.08em;text-transform:uppercase;font-size:10.5px;font-weight:600;padding-top:2px}" +
  ".ea-file-ctas{display:flex;flex-wrap:wrap;align-items:center;gap:18px}" +
  ".ea-file .ea-file-go{gap:8px;background:var(--fg);color:var(--bg)}" +
  ".ea-file-study{color:inherit}" +
  // stage 3
  ".ea-lead{position:absolute;left:50%;top:22%;width:min(640px,90vw);display:flex;flex-direction:column;align-items:center;gap:14px;z-index:3}" +
  ".ea-lead .ea-eyebrow{margin-bottom:0}" +
  ".ea-lead .ea-small{max-width:340px}" +
  ".ea-wall{position:absolute;left:0;top:0;border-radius:12px;overflow:hidden;opacity:0;will-change:transform}" +
  ".ea-wall img{width:100%;height:100%;object-fit:cover}" +
  ".ea-orange{position:absolute;overflow:hidden;background:#48372F;z-index:2;box-shadow:0 40px 70px -40px rgba(72,55,47,.3)}" +
  ".ea-orange>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 22%}" +
  ".ea-orange-ui{position:absolute;inset:0;opacity:0;transition:opacity .5s " + EASE + "}" +
  ".ea-card-on .ea-orange-ui{opacity:1}" +
  ".ea-t10{left:14px;top:40px;--r:-10deg;height:24px;font-size:11px;padding:0 10px}" +
  ".ea-card-on .ea-t10{opacity:1;transform:rotate(var(--r))}" +
  ".ea-like{position:absolute;right:12px;top:12px;display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 10px;border-radius:999px;background:#fff;color:#48372F;font-size:10px;font-weight:500}" +
  ".ea-like.on{color:#C8A1B1}" +
  ".ea-by{position:absolute;left:12px;bottom:12px;display:flex;align-items:center;gap:8px;color:#fff}" +
  ".ea-by img{width:28px;height:28px;border-radius:8px;object-fit:cover}" +
  ".ea-by b{display:block;font-size:12px;font-weight:600}" +
  ".ea-by small{display:block;font-size:10px;opacity:.75}" +
  // pricing
  ".ea-price{padding:clamp(56px,7vh,80px) 0 clamp(40px,5vh,56px)}" +
  ".ea-price-grid{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}" +
  ".ea-plans{position:relative;height:clamp(220px,18vw,260px);opacity:0;transition:opacity .6s " + EASE + "}" +
  ".ea-plans.ea-in{opacity:1}" +
  ".ea-plan{position:absolute;top:10%;width:clamp(150px,13.5vw,195px);height:clamp(150px,13.5vw,195px);border-radius:14px;background:var(--card);padding:16px;display:flex;flex-direction:column;box-shadow:0 30px 40px -30px rgba(72,55,47,.21);transform:translate3d(0,60px,0) rotate(0deg);transition:transform 1s cubic-bezier(.34,1.3,.64,1)}" +
  ".ea-plan small{font-size:11px;font-weight:500}" +
  ".ea-plan b{font-size:clamp(40px,4.2vw,60px);line-height:1;font-weight:600;letter-spacing:-.04em;margin-top:8px}" +
  ".ea-plan sup{font-size:.34em;vertical-align:.95em;margin:0 1px;letter-spacing:0}" +
  ".ea-plan b small{font-size:.3em;font-weight:500;letter-spacing:0;margin-left:2px}" +
  ".ea-plan em{margin-top:auto;font-style:normal;font-size:9.5px;color:var(--mute)}" +
  ".ea-p1{left:6%;z-index:1}" +
  ".ea-p2{left:34%;top:0;z-index:2;background:var(--orange);color:#fff;height:clamp(165px,14.5vw,210px)}" +
  ".ea-p2 em{color:rgba(255,255,255,.85)}" +
  ".ea-p3{left:62%;top:14%;z-index:1}" +
  ".ea-in .ea-p1{transform:rotate(-3deg)}.ea-in .ea-p2{transform:rotate(-1deg);transition-delay:.1s}.ea-in .ea-p3{transform:rotate(5deg);transition-delay:.2s}" +
  ".ea-pop-pill{position:absolute;right:12px;top:12px;height:20px;padding:0 9px;border-radius:999px;background:#fff;color:#48372F;font-size:9.5px;font-weight:600;display:inline-flex;align-items:center;transform:rotate(8deg)}" +
  // certificates: framed papers on a shelf; the white mat keeps every certificate uncropped
  ".ea-certs{margin-top:clamp(56px,8vh,96px)}" +
  ".ea-cert-row{list-style:none;margin:0;padding:8px 0 0;display:flex;align-items:flex-end;gap:clamp(28px,4vw,64px);--mh:clamp(210px,19vw,270px)}" +
  ".ea-cert-row li{flex:0 0 auto;width:min-content;display:flex;flex-direction:column;opacity:0;transform:translate3d(0,40px,0);transition:opacity .8s " + EASE + ",transform .9s cubic-bezier(.34,1.3,.64,1);transition-delay:calc(var(--i) * 110ms)}" +
  ".ea-cert-row li:nth-child(1){--r:-2deg}.ea-cert-row li:nth-child(2){--r:1.5deg}.ea-cert-row li:nth-child(3){--r:-1deg}" +
  ".ea-cert-row.ea-in li{opacity:1;transform:none}" +
  ".ea-mat{display:block;padding:12px;background:#fff;border:1px solid var(--line);border-radius:4px;cursor:zoom-in;box-shadow:0 1px 0 var(--line),0 30px 40px -28px rgba(72,55,47,.32);transform:rotate(var(--r));transition:transform .5s " + EASE + ",box-shadow .5s " + EASE + "}" +
  ".ea-mat img{display:block;height:var(--mh);width:auto;max-width:none}" +
  ".ea-mat:hover,.ea-mat:focus-visible{transform:translate3d(0,-8px,0) rotate(0deg);box-shadow:0 1px 0 var(--line),0 40px 50px -30px rgba(72,55,47,.4)}" +
  ".ea-mat:focus-visible{outline:2px solid var(--red);outline-offset:4px}" +
  ".ea-cert-row small{margin-top:22px;font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--red)}" +
  ".ea-cert-row b{margin-top:6px;font-size:15px;line-height:1.3;font-weight:500;letter-spacing:-.01em}" +
  ".ea-cert-row em{margin-top:4px;font-style:normal;font-size:12.5px;color:var(--mute)}" +
  ".ea-cert-row .ea-verify{margin-top:10px;align-self:flex-start;font-size:11px}" +
  ".ea-lb{position:fixed;inset:0;z-index:200;display:grid;place-items:center;padding:clamp(16px,4vw,48px);background:rgba(72,55,47,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);cursor:zoom-out;animation:ea-lb-in .35s " + EASE + "}" +
  ".ea-lb figure{margin:0;display:flex;flex-direction:column;max-width:100%;background:var(--card);border-radius:14px;padding:12px;box-shadow:0 40px 80px -30px rgba(0,0,0,.45);cursor:auto;animation:ea-lb-up .45s " + EASE + "}" +
  ".ea-lb img{display:block;max-width:min(1100px,100%);max-height:calc(100svh - 170px);width:auto;height:auto;margin:0 auto;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:4px}" +
  ".ea-lb figcaption{display:flex;align-items:center;gap:16px;padding:14px 4px 2px}" +
  ".ea-lb figcaption>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}" +
  ".ea-lb small{font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--red)}" +
  ".ea-lb b{font-size:15px;font-weight:500}" +
  ".ea-lb-verify{flex:none;display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:999px;border:1px solid var(--ink);color:var(--ink);font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;transition:background .35s " + EASE + ",color .35s " + EASE + "}.ea-lb-verify:hover{background:var(--ink);color:var(--bg)}" +
  ".ea-lb-x{flex:none;margin-left:auto;width:40px;height:40px;border-radius:50%;background:var(--ink);color:var(--bg);font-size:22px;line-height:1;display:grid;place-items:center;cursor:pointer;transition:transform .3s " + EASE + "}.ea-lb-x:hover{transform:rotate(90deg)}" +
  "@keyframes ea-lb-in{from{opacity:0}}@keyframes ea-lb-up{from{opacity:0;transform:translate3d(0,24px,0) scale(.97)}}" +
  // lime
  ".ea-lime-sec{padding:0 clamp(16px,8.75vw,126px) clamp(16px,2vh,24px)}" +
  ".ea-lime{position:relative;height:clamp(200px,26vh,260px);border-radius:16px;background:var(--lime);color:#F4F3EE;overflow:hidden}" +
  ".ea-water{position:absolute;left:-2%;top:6%;font-size:clamp(200px,30vw,440px);line-height:.8;font-weight:600;letter-spacing:-.06em;color:rgba(255,255,255,.18);pointer-events:none}" +
  ".ea-pilebox{position:absolute;left:0;right:0;bottom:0;top:0;cursor:crosshair}" +
  ".ea-ball{position:absolute;left:0;top:0;width:72px;height:72px;border-radius:50%;background:#fff;color:#48372F;display:grid;place-items:center;transform:translate3d(-100px,-200px,0);will-change:transform;box-shadow:0 6px 12px -8px rgba(72,55,47,.24)}" +
  // duo
  ".ea-duo{padding:clamp(16px,2vh,24px) 0 clamp(56px,8vh,88px)}" +
  ".ea-duo-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(12px,1.9vw,27px);padding:0 clamp(16px,8.75vw,126px)}" +
  ".ea-meet,.ea-arch{position:relative;height:clamp(460px,45vw,650px);border-radius:16px;overflow:hidden;opacity:0;transform:translate3d(0,50px,0);transition:opacity .9s " + EASE + ",transform .9s " + EASE + "}" +
  ".ea-meet.ea-in,.ea-arch.ea-in{opacity:1;transform:none}" +
  ".ea-meet{background:#6D6943;color:#fff}" +
  ".ea-arch{background:#fff;color:#48372F}" +
  ".ea-meet>img,.ea-arch>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform 1.4s " + EASE + "}" +
  ".ea-arch>img{inset:-4% -6% auto auto;width:88%;height:78%;object-position:50% 40%}" +
  ".ea-meet::after{content:'';position:absolute;inset:45% 0 0;background:linear-gradient(180deg,rgba(109,105,67,0),rgba(109,105,67,.9) 70%);pointer-events:none}" +
  ".ea-meet>div,.ea-arch>div{position:absolute;z-index:1;left:26px;right:26px;bottom:26px;display:flex;flex-direction:column;gap:10px;align-items:flex-start}" +
  ".ea-meet h3 span{color:#C8A1B1}" +
  ".ea-meet .ea-small{color:rgba(255,255,255,.75);max-width:300px}" +
  ".ea-arch .ea-small{color:#7A6A60;max-width:330px}" +
  ".ea-arch .ea-btn{background:#48372F;color:#fff}" +
  // footer
  ".ea-foot{background:var(--foot);padding:clamp(50px,7vh,70px) 0 clamp(30px,5vh,46px)}" +
  ".ea-foot-grid{display:grid;grid-template-columns:1.4fr .8fr .8fr .6fr;gap:32px;position:relative}" +
  ".ea-foot-grid .ea-small{max-width:280px;margin-top:12px}" +
  ".ea-foot .ea-h4{font-size:clamp(17px,1.45vw,21px)}" +
  ".ea-foot-dots{font-size:9px;letter-spacing:.1em;vertical-align:4px;margin-left:12px;padding:3px 7px;border-radius:999px;background:var(--card)}" +
  ".ea-mail{display:inline-block;margin-top:6px;font-size:12.5px;font-weight:500;border-bottom:1px solid var(--line)}" +
  ".ea-socials{display:flex;gap:8px;margin-top:22px}" +
  ".ea-socials a{width:26px;height:26px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--mute);transition:color .3s ease,border-color .3s ease}" +
  ".ea-foot ul{display:flex;flex-direction:column;gap:11px;font-size:12.5px}" +
  ".ea-foot li{display:flex;align-items:center;gap:6px}" +
  ".ea-new,.ea-soon{height:16px;padding:0 7px;border-radius:999px;font-size:9px;display:inline-flex;align-items:center}" +
  ".ea-new{background:#C8A1B1;color:#48372F}" +
  ".ea-soon{background:#ECE9E0;color:#6D6943}" +
  ".ea-copy{position:absolute;right:clamp(20px,7.1vw,102px);bottom:0;font-size:10.5px;color:var(--mute)}" +
  // hover — only where a mouse can hover
  "@media (hover:hover) and (pointer:fine){" +
  ".ea-link:hover::after,.ea-ghost:hover::after,.ea-textlink:hover::after{transform:scaleX(1);transform-origin:0 50%}" +
  ".ea-round:hover,.ea-arrows button:hover{transform:scale(1.1)}" +
  ".ea-btn:hover{transform:translate3d(0,-2px,0);box-shadow:0 12px 24px -12px rgba(72,55,47,.27)}" +
  ".ea-arc:hover img,.ea-photo:hover img,.ea-meet:hover>img,.ea-arch:hover>img{transform:scale(1.05)}" +
  ".ea-b1:hover .ea-pile img:nth-child(1){transform:translate(-80%,-44%) rotate(-18deg)}" +
  ".ea-b1:hover .ea-pile img:nth-child(3){transform:translate(-18%,-58%) rotate(14deg)}" +
  ".ea-plan:hover{transform:translate3d(0,-10px,0) rotate(0deg)!important;transition-duration:.45s;transition-delay:0s!important}" +
  ".ea-socials a:hover{color:var(--ink);border-color:var(--ink)}" +
  ".ea-av:hover{transform:translate3d(0,calc(var(--y) - 6px),0) scale(1.08);transition:transform .35s " + EASE + "}" +
  "}" +
  // tablet / phone
  "@media (max-width:1023px){.ea-links{display:none}.ea-market-grid{grid-template-columns:1fr}.ea-market-right{grid-column:1;margin-top:0}.ea-viewall{position:static;margin-bottom:16px}.ea-price-grid{grid-template-columns:1fr}.ea-foot-grid{grid-template-columns:1fr 1fr}.ea-copy{position:static;grid-column:1/-1}}" +
  "@media (max-width:767px){" +
  // phones: shorter pinned stages, quicker word reveals, and the "Behind the store" circles as a 3 × 2 grid so vertical swipes never get caught sideways
  ".ea-root{--ea-k:.65}" +
  ".ea-w{transition-duration:.45s;transition-delay:calc(var(--i) * 35ms)}" +
  ".ea-market .ea-rail-track{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;width:auto}.ea-market .ea-arc{width:auto}.ea-market .ea-arc div{width:100%;height:auto;aspect-ratio:1;padding:8px}.ea-fits .ea-arc-arrows,.ea-fits .ea-progress{display:none}" +
  ".ea-built-grid{grid-template-columns:1fr;gap:28px}.ea-built-copy{display:contents}.ea-built-intro{order:1;padding-bottom:0}.ea-built-stick{order:2;position:static;height:auto;padding:0}.ea-dev{--pw:min(250px,64vw)}" +
  ".ea-built-steps{order:3;display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -24px;padding:0 24px 8px;scroll-padding:0 24px;scrollbar-width:none}.ea-built-steps::-webkit-scrollbar{display:none}" +
  ".ea-built-steps li{min-height:0;flex:0 0 82%;scroll-snap-align:start}.ea-built-steps button{opacity:1;border:1px solid var(--line);border-radius:14px;padding:18px;background:var(--card);height:100%;align-content:start}.ea-built-steps li.ea-on button{border-color:var(--ink)}" +
  ".ea-nav{height:76px;margin-bottom:-76px;padding-top:16px}" +
  ".ea-nav::before{-webkit-backdrop-filter:none;backdrop-filter:none;background:rgba(244,243,238,.97)}" +
  ".ea-hero{padding:0 24px}.ea-h1{font-size:clamp(30px,8.4vw,40px);line-height:1.06}.ea-hero .ea-script{font-size:clamp(30px,8.4vw,38px)}.ea-hero-foot{padding:0 28px}.ea-hero-foot p{text-wrap:balance;hyphens:none}" +
  ".ea-w{filter:none;transition-property:opacity,transform}.ea-arc div{filter:none;transition-property:opacity,transform}" +
  ".ea-show{top:84px}.ea-show .ea-btns{margin-top:18px}.ea-wrapp{margin-top:14px}" +
  ".ea-t3{left:12%;top:calc(56% + var(--sdy,0px))}.ea-t4{left:66%;top:calc(62% + var(--sdy,0px))}.ea-updown{display:none}" +
  ".ea-t1{left:8%}.ea-t2{left:auto;right:8%}" +
  ".ea-t6{left:6%;top:16%}.ea-t7{left:auto;right:6%;top:18%}" +
  ".ea-vision{top:96px}.ea-doodles{display:none}" +
  ".ea-folder-tab{font-size:12px}.ea-folder-bar{top:40px;height:46px;font-size:12px}" +
  ".ea-bento{grid-template-columns:1fr}.ea-col-r{padding-top:0}" +
  ".ea-duo-grid{grid-template-columns:1fr}" +
  ".ea-plan{width:42%;height:auto;aspect-ratio:1}.ea-p1{left:0}.ea-p2{left:29%;height:auto}.ea-p3{left:58%}" +
  ".ea-cert-row{--mh:210px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 calc(-1 * clamp(20px,7.1vw,102px));padding:16px clamp(20px,7.1vw,102px) 12px;scroll-padding:0 clamp(20px,7.1vw,102px);gap:24px;align-items:flex-start;scrollbar-width:none}.ea-cert-row::-webkit-scrollbar{display:none}" +
  ".ea-cert-row li{scroll-snap-align:start}" +
  ".ea-lb{padding:12px}.ea-lb img{max-height:calc(100svh - 190px)}.ea-lb figcaption{flex-wrap:wrap;gap:10px 12px}.ea-lb figcaption>span{flex-basis:100%}" +
  ".ea-ball{width:48px;height:48px}.ea-ball svg{width:24px;height:24px}" +
  ".ea-trust-head{flex-direction:column;align-items:flex-start}" +
  ".ea-gate .ea-t5{display:none}" +
  ".ea-files-head{flex-direction:column;align-items:flex-start}.ea-file-tab{grid-template-columns:30px 1fr 32px;gap:10px;padding:18px 16px 26px}.ea-file-kind{display:none}.ea-file-inner{grid-template-columns:1fr;padding:0 16px}.ea-file{margin-top:-8px}.ea-file::before{left:calc(var(--i) * 70% / (var(--n) - 1));width:30%;top:-12px;height:22px}.ea-file-tab{padding-bottom:30px}.ea-file-info dl div{grid-template-columns:92px 1fr}" +
  ".ea-switch,.ea-more{display:none}.ea-watch{left:14px;bottom:14px;max-width:calc(100% - 128px);padding:0 12px;font-size:11.5px}.ea-arrows{right:14px;bottom:12px}" +
  ".ea-arch{height:auto;min-height:520px}.ea-arch>img{inset:0 0 auto auto;width:100%;height:56%;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}" +
  "}" +
  // reduced motion: no time-based motion; scroll-linked stages follow the scrollbar only
  "@media (prefers-reduced-motion:reduce){" +
  ".ea-hot::after{animation:none}.ea-dev-page,.ea-dev-page.ea-on{transform:none}" +
  ".ea-band [data-dup]{display:none}" +
  ".ea-w,.ea-late,.ea-fade,.ea-tag,.ea-doodle,.ea-bcard,.ea-banner,.ea-banner img,.ea-arc div,.ea-plan,.ea-meet,.ea-arch,.ea-market-right,.ea-plans,.ea-rail-track,.ea-progress i{transition:none!important}" +
  ".ea-w{opacity:1;filter:none;transform:none}" +
  ".ea-late,.ea-fade,.ea-bcard,.ea-banner,.ea-meet,.ea-arch,.ea-market-right,.ea-plans,.ea-arc div{opacity:1;filter:none;transform:none}" +
  ".ea-logos-track{animation:none}" +
  ".ea-cert-row li,.ea-mat{transition:none!important}.ea-cert-row li{opacity:1;transform:none}.ea-lb,.ea-lb figure{animation:none}" +
  "}" +
  ".ea-reduce .ea-w{transition:none;opacity:1;filter:none;transform:none}"
