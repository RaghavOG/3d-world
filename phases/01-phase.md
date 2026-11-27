# Phase 01: Real-World 3D Games Lounge & Zero-Asset Architecture

- **Status:** Approved / In Progress
- **Project Name:** **OmniPlay 3D: The Real-World Sports & Games Lounge**

---

## 1. Curated Lineup: 15 Real-World Physical & Tabletop Games

All 15 games simulate real-world physical games that people play in social clubs, living rooms, sports bars, and outdoor lawns:

### Group 1: Cue Sports & Tabletop Classics
1. **8-Ball Pool / Billiards**: Realistic felt table, pocket drops, cue ball English/spin control, ghost ball aiming line, cue stick pull-and-release, realistic ball-to-ball collisions.
2. **Table Tennis / Ping Pong**: Isometric 3D table, paddle sweep/angle physics, ball spin (topspin, backspin), net bounce, and AI rally opponent.
3. **Air Hockey**: Perforated air table, floating puck glide, rubber rail rebounds, tactile touch/mouse mallet movement, goal flash effects.
4. **Foosball / Table Soccer**: Rotating rods with miniature players, flicking the ball into the net, defensive wall blocks.
5. **Carrom Board**: Polished wooden board, center circle coin formation, striker placement, flick velocity, and corner pocket scoring.

### Group 2: Alley & Precision Target Sports
6. **Ten-Pin Bowling**: Hardwood bowling lane, ball weight and curve swipe control, multi-pin chain-reaction physics, spare/strike scoring.
7. **Dartboard (501 / Around the Clock)**: Official bristle board, flight arc physics, bullseye precision aim, double-ring finishes.
8. **Archery Target Range**: Olympic-style concentric target rings, wind drift indicator, bow draw tension gauge, release stabilization.
9. **Cornhole (Bean Bag Toss)**: Angled wooden board with hole, bean bag trajectory, sliding on wood, cancellation scoring.
10. **Basketball Free Throw & 3-Point Contest**: Regulation hoop with rim bounce, chain net physics, flick arc gesture, streak multiplier.

### Group 3: Brain & Tactile Parlor Games
11. **3D Chess**: Lathe-modeled wooden/marble pieces, smooth camera orbit, legal move highlights, Minimax AI bot + Local Pass-and-Play.
12. **3D Mini Golf (Putting Green)**: Realistic grass putting surface, slopes, water hazards, sand traps, wind, drag-to-putt power bar.
13. **3D Connect 4**: Vertical wooden rack, tactile gravity-dropping checkers, column hover raycasting, Minimax AI bot.
14. **3D Jenga / Wooden Tower**: Delicate wooden block removal physics, center-of-mass balance calculation, toppling tower collapse.
15. **3D Labyrinth (Wooden Tilt Box)**: Mechanical dual-knob or mobile gyroscope tilt, steel ball momentum, navigating around trap holes.

---

## 2. Multi-Phase Implementation Roadmap

```
┌────────────────────────────────────────────────────────────────────────┐
│ Phase 01: Foundation, Decisions & Real-World Game Catalog (Current)    │
│ - ADR-01 finalized, catalog established, PWA requirements locked       │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 02: Core Lounge Shell, 3D Engine & Procedural Asset Pipeline     │
│ - Vite + TypeScript + Three.js project scaffolding                     │
│ - Zero-asset procedural mesh factory (tables, boards, cues, pins)      │
│ - Web Audio API physical sound synthesizer (wood, felt, metal, net)    │
│ - Glassmorphic Lounge UI & Game Switcher HUD                           │
│ - Mobile touch gesture engine & PWA offline service worker             │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 03: Flagship Sports & Tabletop Bundle (First 5 Real-World Games) │
│ - 🎱 Game 01: 8-Ball Pool (Cue stick physics, spin, ball collisions)   │
│ - ♟️ Game 02: 3D Chess (Lathe pieces, Minimax AI, Pass-and-Play)       │
│ - 🎳 Game 03: Ten-Pin Bowling (Lane physics, curve flick, 10 pins)     │
│ - 🏓 Game 04: Table Tennis (Paddle tracking, spin, AI rally)           │
│ - ⛳ Game 05: 3D Mini Golf (Slopes, putting power, hole physics)       │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 04: Alley & Precision Bundle (Next 5 Real-World Games)           │
│ - 🎯 Game 06: Darts 501 (Bristle board, throw arc, bullseye)          │
│ - 🏒 Game 07: Air Hockey (Puck glide, rail bounces, mallet drag)       │
│ - 🏀 Game 08: Basketball Free Throw (Arc flick, rim collision, swish)  │
│ - 🔴 Game 09: 3D Connect 4 (Gravity drop, board raycasting, AI bot)    │
│ - 🏹 Game 10: Archery Target (Bow draw, wind drift, target rings)      │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 05: Tactile Parlor & Outdoor Bundle (Final 5 Games)              │
│ - 🪵 Game 11: 3D Jenga Wooden Tower (Balance, block pull physics)      │
│ - ⚽ Game 12: Foosball Table Soccer (Rod rotation, goal scoring)       │
│ - 🪵 Game 13: Labyrinth Tilt Maze (Gyro/knob tilt, steel ball)         │
│ - 🎯 Game 14: Cornhole Toss (Bag flight, wood slide, hole drop)        │
│ - ⚪ Game 15: Carrom Board (Striker placement, disc rebounds)          │
├────────────────────────────────────────────────────────────────────────┤
│ Phase 06: Mobile Performance Audit, Vercel Deployment & PWA Polish     │
│ - 60 FPS mobile audit on mid/low-end phones                            │
│ - Offline storage & local high scores                                  │
│ - Vercel deployment with sub-1.5MB total bundle size                   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Next Milestone: Phase 02 Execution

Phase 02 will scaffold the Vite + TypeScript + Three.js application, build the reusable procedural equipment generator, and launch the modern glassmorphic game lounge.
