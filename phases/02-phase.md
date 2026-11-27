# Phase 02: Complexity-Ranked Game Pipeline & Engineering Architecture

- **Status:** In Progress / Architecture Blueprint
- **Focus:** Engineering Foundation, Next.js Scaffold, Database Integration & Easy-to-Advanced Game Rollout

---

## 1. Complexity-Ranked Game Development Sequence

To ensure immediate working playability, rapid user feedback, and robust architecture, games are strictly sequenced from **easiest to build** (discrete grid & simple raycasting) to **most advanced** (complex multi-body rigid-body and elastic collision physics):

```
┌────────────────────────────────────────────────────────────────────────┐
│ TIER 1: SIMPLE & INSTANT (Phase 2A)                                    │
│ - Discrete logic, raycasting selection, simple linear animations       │
│ 1. 3D Tic-Tac-Toe / Qubic (Grid raycast, minimax bot, drop animation) │
│ 2. 3D Connect 4 (Gravity drop, column hover, turn indicator)           │
│ 3. 3D Tower Stacker (Slicing geometry math, color palettes, physics)   │
│ 4. 3D Air Hockey (2D boundary physics in 3D, mallet drag, goal detect) │
│ 5. Darts 501 / Target Range (Throw trajectory, dartboard zone rings)   │
├────────────────────────────────────────────────────────────────────────┤
│ TIER 2: INTERMEDIATE PHYSICS & ALGORITHMS (Phase 2B)                   │
│ - Continuous physics, momentum, curve sweeps, deeper state machines   │
│ 6. 3D Mini Golf (Putting impulse, slopes, friction, hole gravity)      │
│ 7. Ten-Pin Bowling (Curve swipe gesture, pin chain-reaction collisions)│
│ 8. Basketball Shootout (Arc trajectory, rim bounce, chain net swish)   │
│ 9. Cornhole Toss (Bag flight parabola, wooden slide friction, hole in) │
│ 10. 3D Chess (Piece move validators, checkmate solver, Minimax AI)     │
├────────────────────────────────────────────────────────────────────────┤
│ TIER 3: ADVANCED DYNAMICS & MULTI-BODY PHYSICS (Phase 2C)              │
│ - Complex multi-body collisions, gyroscopes, spin vectors, spring bars │
│ 11. 8-Ball Pool (Cue English/spin, bank shots, pocket drops)           │
│ 12. Table Tennis (Paddle slice, topspin/backspin, net bounce, AI rally)│
│ 13. 3D Jenga Wooden Tower (Center of gravity, friction block pulls)    │
│ 14. Labyrinth Tilt Box (Gyroscope / virtual knob box tilt, marble run) │
│ 15. Carrom Board (Striker placement, coin rebound angles, pockets)     │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Deep Engineering Features & Systems

### A. 3D Zero-Asset Procedural Mesh Engine
- **No external `.gltf` or `.obj` files:** All 3D items (chess pawns, golf balls, pool tables, darts, bowling pins) are created at runtime via custom Three.js parametric geometries:
  - `THREE.LatheGeometry` for rotationally symmetric objects (chess pieces, pins, cups).
  - `THREE.ExtrudeGeometry` for tables, ramps, and custom bevels.
  - Procedural Canvas Textures for dartboard numbers, green felt, and wood grain.
- **InstancedMesh Rendering:** Repeated objects (coins, pins, bricks) are rendered in a **single draw call**.

### B. Zero-Lag Performance & Memory Architecture
- **Zero-Allocation Game Loop:** Pre-allocated reusable math structs (`_v1`, `_v2`, `_quat`, `_raycaster`) prevent JavaScript Garbage Collection (GC) stutters.
- **Dynamic Mobile Fill-Rate Governor:** Automatically clamps pixel ratio to `Math.min(window.devicePixelRatio, 2.0)` and throttles particle count on budget devices to sustain a locked **60–120 FPS**.

### C. Procedural Audio Synthesizer (Web Audio API)
- Zero sound files to download.
- Custom Web Audio nodes synthesize:
  - Wooden piece placement clicks
  - Ball strikes and pool cue impacts
  - Bowling pin crashes
  - Dartboard thuds and basketball swishes

### D. Next.js 15 Full-Stack Backend
- **Server Actions & Edge Endpoints:**
  - `POST /api/scores` — Validate and record game score with tamper detection.
  - `GET /api/leaderboard?gameId=...` — Edge-cached top 100 players query.
  - `POST /api/sessions/save` & `GET /api/sessions/resume` — Save board state in PostgreSQL/MongoDB.
- **Database Connection Strategy:**
  - Connection pooling via Prisma Client and PostgreSQL (Neon/Supabase) with zero-cold-start latency.
  - Fully interchangeable with MongoDB Atlas.

### E. Offline-First PWA Synchronization
- If the user loses internet connection while playing:
  1. Scores and progress save immediately to **IndexedDB / LocalStorage**.
  2. Game remains 100% playable via Service Worker offline caching.
  3. When network connectivity restores, a background sync service flushes pending scores to the cloud database.

---

## 3. Immediate Implementation Steps for Phase 02

1. **Scaffold Next.js 15 Project with TypeScript & Tailwind CSS.**
2. **Build the Shared 3D Viewport & WebGL Canvas Manager.**
3. **Implement the Procedural Audio Synthesizer (`soundEngine.ts`).**
4. **Build Game #1 (3D Tic-Tac-Toe / Qubic) & Game #2 (3D Connect 4) with working AI and touch controls.**
5. **Set up the Prisma schema & database connection layer.**
