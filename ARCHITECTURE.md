# 🕹️ HYPER3D ARCADE — Project Architecture & Engineering Specification

> **A zero-lag, instant-loading 3D Web & Mobile PWA Arcade featuring 12–15 playable games.**  
> Optimized for locked 60–120 FPS on budget mobile devices and desktop browsers. Fully deployable on **Vercel** with offline-first PWA support.

---

## 1. High-Level System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        HYPER3D ARCADE PWA                              │
├────────────────────────────────────────────────────────────────────────┤
│ ┌──────────────────────┐ ┌───────────────────────┐ ┌─────────────────┐ │
│ │  App Shell & PWA     │ │   Audio Synthesizer   │ │ Unified Input   │ │
│ │  (Install, Offline)  │ │ (Web Audio API / ZzFX)│ │ (Touch/Key/Pad) │ │
│ └──────────┬───────────┘ └───────────┬───────────┘ └────────┬────────┘ │
│            │                         │                      │          │
│            ▼                         ▼                      ▼          │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │                  ARCADE CORE & GAME RUNTIME                        │ │
│ │  - Game State Machine (Menu, Loading, Playing, Paused, Game Over)  │ │
│ │  - LocalStorage & IndexedDB High Scores & Progression               │ │
│ │  - Shared Camera, Lighting & Viewport Manager                      │ │
│ └──────────────────────────────────┬─────────────────────────────────┘ │
│                                    │                                   │
│                                    ▼                                   │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │                   3D ENGINE & ZERO-ASSET PIPELINE                  │ │
│ │  - WebGL / Three.js Canvas (Hardware Accelerated)                  │ │
│ │  - Procedural BufferGeometry (0 External .GLTF/.OBJ Files)         │ │
│ │  - InstancedMesh Batching (1 Draw Call for repeated elements)      │ │
│ │  - Mobile Fill-Rate Governor (DPI clamped to <= 2.0, no AA on mobile)│
│ └──────────────────────────────────┬─────────────────────────────────┘ │
│                                    │                                   │
│                                    ▼                                   │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │                     12–15 MODULAR 3D GAMES                         │ │
│ │  [Chess 3D]    [Tic-Tac-Toe 3D]    [Slope Ball]     [Stacker 3D]   │ │
│ │  [Snake 3D]    [Mini Golf 3D]      [Air Hockey]     [Connect 4 3D] │ │
│ │  [Pinball]     [Block Breaker 3D]  [Target Range]   [Labyrinth]    │ │
│ └────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Zero-Asset, Zero-Lag Engineering Rules

Traditional web games struggle with 50MB+ 3D model downloads (`.glb`/`.gltf`), uncompressed sound effects, and heavy shaders that kill battery and drop frames on mobile phones.

This project implements strict **Zero-Asset, Zero-Lag Rules**:

| Bottleneck | Problem in Normal Games | Hyper3D Architectural Solution |
| :--- | :--- | :--- |
| **Initial Load Time** | 30MB–80MB download of textures, 3D meshes, and MP3 files. | **Procedural Mesh Generation**: Chess pieces, balls, tracks, and boards are generated using procedural math (`CylinderGeometry`, `LatheGeometry`, parametric curves). Zero external 3D asset downloads. Total initial bundle is **< 1.5MB**! |
| **Mobile Fill-Rate** | Overheating, battery drain, and frame drops on retina screens (DPI 3x). | Strict DPI ceiling: `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`. Antialiasing disabled on mobile; dynamic resolution scaling if FPS drops below 55. |
| **Draw Calls** | Hundreds of draw calls for individual scene objects. | Aggressive `THREE.InstancedMesh` batching and geometry merging (`BufferGeometryUtils.mergeGeometries`). Every game operates under **under 40 draw calls**. |
| **Audio Latency** | Loading 50 separate MP3s causing network delay and stutter. | **Web Audio API Procedural Synthesizer**: Sound effects (coin pickups, clicks, bounces, explosions, win fanfare) are generated in real-time via oscillator frequencies and noise envelopes (ZzFX architecture). 0 bytes of external audio files. |
| **Garbage Collection** | Instantiating vectors (`new THREE.Vector3()`) in tick loops causes stutter every 2 seconds. | **Zero Allocation Tick Loop**: All reusable vectors, quaternions, and raycasters are pre-allocated at module scope (`_v1`, `_v2`, `_raycaster`). Zero GC spikes. |
| **Network & Hosting** | Server lag or database bottlenecks. | **100% Client-Side / Edge-Cached**: Static single-page application deployable on **Vercel** with instant global CDN delivery and full PWA Service Worker caching for offline play. |

---

## 3. Technology Stack

- **Build Tool**: Vite + TypeScript (Blazing fast HMR, sub-second production builds, tree-shaking).
- **Core 3D Engine**: Three.js (Optimized WebGL renderer with custom procedural mesh factories).
- **Physics**: Lightweight deterministic physics (custom raycast/AABB physics for arcade games + minimal Ammo/Rapier/Cannon engine where continuous collision is needed).
- **UI & HUD**: Modern Glassmorphic Tailwind CSS / Vanilla CSS3 overlays (GPU accelerated layer compositing).
- **Audio**: Web Audio API Procedural Sound Engine (ZzFX-based micro-synth).
- **PWA**: Service Worker with Cache-First strategy, Web App Manifest (`display: standalone`, screen orientation lock, app icons).
- **Deployment**: Vercel Static Hosting (1-click deploy, zero configuration, instant edge caching).
