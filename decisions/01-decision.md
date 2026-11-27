# Decision 01: Core Architecture, Real-World Games Pivot & Zero-Asset Pipeline

- **Date:** 2026-11-27
- **Status:** Accepted
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Pivot: Real-World Games Focus

Based on design alignment, the project pivots from abstract arcade mini-games to **tactile Real-World Physical & Tabletop Games** (Sports, Bar Games, Tabletop classics, and Lawn Games).

Users want experiences that simulate physical activities they enjoy in reality:
- Striking cue balls in **8-Ball Pool / Billiards**
- Slicing and serving in **Table Tennis / Ping Pong**
- Bowling strikes in a **Ten-Pin Bowling Alley**
- Throwing precision darts onto a **Bristle Dartboard**
- Sinking putts on a **Mini Golf Green**
- Swishing free throws on a **Basketball Court**
- Strategizing in classic **3D Chess** and **Connect 4**
- Defending and shooting in **Air Hockey** and **Foosball**
- Flinging bean bags in **Cornhole** and striking discs in **Carrom**

---

## 2. Core Decisions & Architectural Pillars

### A. UI Art Style: Modern Glassmorphic Lounge
- **Theme:** Dark velvet luxury lounge aesthetic (`#0a0b10` background, rich emerald greens, mahogany wood and slate blue accents).
- **HUD:** Frosted glass cards (`backdrop-filter: blur(16px)`, `border: 1px solid rgba(255,255,255,0.1)`).
- **Feel:** Premium, clean, tactile, and responsive.

### B. Game Modes & Multiplayer Strategy
- **Primary:** Intelligent heuristic / physics AI bots + Local Pass-and-Play (Zero server required, 100% playable offline).
- **Architecture Hook:** Pluggable signaling interface prepared for future WebRTC Peer-to-Peer online multiplayer.

### C. Zero-Asset Procedural 3D Pipeline
- **Procedural Tables & Equipment:** 
  - Pool table felt, wooden rails, pockets, and balls generated using Three.js procedural geometries.
  - Dartboard procedural canvas texture with wire segments.
  - Chess pieces procedurally lathed via spline rotation (`THREE.LatheGeometry`).
  - Bowling pins with accurate physical weight centers.
- **Initial Load:** Sub-1.5MB total bundle. Zero 50MB external `.gltf` model downloads.
- **Audio Engine:** Real-time Web Audio API synthesizer for tactile physical sounds (wooden ball clicks, cue strikes, pin crashes, swish net, dart thuds).

### D. Tactile Mobile-First Physics Controls
- **Touch-to-Interact:** Natural physical gestures:
  - Drag-and-release cue stick pull for Pool.
  - Swipe-and-flick arc for Bowling and Basketball.
  - Direct paddle tracking for Table Tennis and Air Hockey.
  - Pull-and-aim tension for Archery and Darts.
  - Haptic feedback (`navigator.vibrate`) on impact and goals.

---

## 3. Technology Stack

- **Framework / Runtime:** Vite + TypeScript + Three.js (WebGL 2.0).
- **Physics Core:** Lightweight deterministic 3D physics (custom impulse & restitution solver for pool/table-tennis/bowling to guarantee 60-120 FPS on mobile).
- **PWA:** Offline Service Worker + Web App Manifest (`display: standalone`, mobile full-screen).
- **Deployment:** Vercel static edge hosting with zero server overhead.
