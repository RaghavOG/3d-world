# 🏆 IRAYA 3D: Open-World 3D City & Multiplayer Sports Arenas

An ultra-smooth, instant-loading 3D Web & Mobile PWA Lounge featuring **15 real-world physical and tabletop games** (8-Ball Pool, Table Tennis, Ten-Pin Bowling, Darts, Chess, Mini Golf, Basketball Free Throw, Air Hockey, and more).

Optimized for locked **60–120 FPS** on mobile devices and desktop browsers. Built with a **Zero-Asset procedural pipeline** (0 heavy 3D model downloads, sub-1.5MB total bundle), realistic physics, and 1-click deployment to **Vercel**.

---

## 📁 Project Documentation & Architecture

All architectural decision records and development phase milestones are organized into dedicated directories:

- 📑 [ARCHITECTURE.md](ARCHITECTURE.md) — Comprehensive technical architecture, performance budgets, and zero-asset rules.
- 🏛️ [decisions/01-decision.md](decisions/01-decision.md) — Architectural Decision Record (ADR 01) on tech stack, real-world sports game pivot, zero-asset rendering, and PWA setup.
- 🗺️ [phases/01-phase.md](phases/01-phase.md) — Phase 01: Complete 15-game catalog specification and multi-phase implementation roadmap.

---

## 🎮 The 15 Real-World Games Lineup

| # | Game | Real-World Activity Simulated | Primary Mechanics & Controls |
| :-: | :--- | :--- | :--- |
| **1** | **8-Ball Pool** | Billiards / Cue Sports | Drag-and-release cue stick, ball-to-ball elastic collisions, spin/English |
| **2** | **3D Chess** | Classic Strategy Tabletop | Procedural lathe pieces, orbit camera, Minimax AI + Pass-and-Play |
| **3** | **Ten-Pin Bowling** | Bowling Alley | Curve swipe gesture, multi-pin chain-reaction physics, strikes & spares |
| **4** | **Table Tennis** | Ping Pong | Fast paddle tracking, topspin/backspin cuts, realistic bounce & rally AI |
| **5** | **Mini Golf** | Putting Green | Slopes, sand traps, water hazards, drag-to-putt power bar |
| **6** | **Darts 501** | Bristle Dartboard | Flight arc trajectory, bullseye precision aim, double-out scoring |
| **7** | **Air Hockey** | Perforated Air Table | High-friction rail rebounds, floating puck glide, touch mallet defense |
| **8** | **Basketball Shootout** | Free Throw / 3-Point Contest | Flick-arc trajectory, rim & backboard physics, swish streak multiplier |
| **9** | **3D Connect 4** | Tabletop Vertical Grid | Checkers gravity drop, column hover raycast, heuristic AI bot |
| **10** | **Archery Range** | Olympic Target Range | Bow tension pull, wind drift compensation, concentric ring scoring |
| **11** | **Jenga Wooden Tower** | Parlor Block Stacking | Center-of-mass balance, delicate block pulling, topple physics |
| **12** | **Foosball** | Table Soccer | Rod rotation & sliding, defensive wall blocks, shot power |
| **13** | **Labyrinth Tilt Box** | Mechanical Tilt Maze | Dual-knob or mobile gyroscope tilt, steel ball momentum, hole avoidance |
| **14** | **Cornhole** | Backyard Bean Bag Toss | Bag toss parabolic trajectory, wooden board slide, hole cancellation |
| **15** | **Carrom Board** | Strike & Pocket Board | Striker placement, carrom men formation, rebound angle physics |

---

## 🚀 Key Engineering Highlights

- **Zero Heavy 3D Assets:** All boards, tables, cues, paddles, pins, and pieces are generated mathematically via WebGL buffer geometries. Zero 50MB `.gltf` downloads.
- **Instant Audio Synthesis:** All sound effects (wood clicks, ball cracks, pin strikes, swish nets) are generated on the fly via the Web Audio API with 0 audio files.
- **Locked 60–120 FPS:** Max 40 draw calls per game, InstancedMesh batching, zero garbage collection in tick loops.
- **Installable PWA:** Plays offline on iOS, Android, and Desktop with full-screen standalone support.
- **Vercel Ready:** Static edge deployment with sub-second time-to-first-byte (TTFB).
