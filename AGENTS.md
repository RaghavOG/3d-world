# AGENTS.md — Multi-Agent Operational Guidelines & Protocols

This document defines the roles, operational boundaries, and verification protocols for AI agents working on the **IRAYA 3D** open-world platform.

---

## 🤖 Agent Roles & Responsibilities

1. **World Architect Agent (`world-architect`)**
   - Owns `src/games/world/LoungeWorld.ts`, `ChunkManager.ts`, `RoadGenerator.ts`, and `CityGenerator.ts`.
   - Responsible for city district layouts, landmark positioning, entrance portal alignments, and real-time IST celestial cycle coordination.
   - Guardrail: Must never place buildings or colliders overlapping road graphs or pedestrian sidewalks.

2. **Physics & Gameplay Engine Agent (`physics-engineer`)**
   - Owns `src/games/world/physics/`, vehicle physics, avatar controllers, and minigame game loops (`src/games/wwe/`, `src/games/connect4/`, `src/games/tictactoe3d/`).
   - Responsible for Rapier 3D integration, kinematic traffic bodies, drift/drag tuning, and character animation lerps.
   - Guardrail: Must clamp delta time (`Math.min(delta, 0.05)`) to eliminate tab-switch physics instability.

3. **Frontend & UX Agent (`frontend-engineer`)**
   - Owns `src/components/`, `src/app/`, HUD displays, minimap, full-screen holographic city map modal, and game canvases.
   - Responsible for responsive mobile/desktop layouts, keybinding listeners, audio triggers, and clean unmount cleanup.
   - Guardrail: Ensure all overlay banners (e.g. Car driving prompt vs Building interaction banner) do not overlap or obscure each other.

4. **Quality & Performance Verifier Agent (`qa-verifier`)**
   - Runs type checks (`npm run build`), bundle size checks, and runtime regression validations.
   - Guardrail: Must ensure total First Load JS stays under budget and all active hubs remain playable without frame drops.

---

## 🛡️ Critical Verification Protocols

Before delivering changes:
1. **Build Gate:** Always execute `npm run build` and ensure exit code `0`.
2. **Unit Test Gate:** Always execute `npm test` after every change and ensure all unit/integration tests pass.
3. **Playwright E2E Gate (Major Changes Only):** Execute `npm run test:e2e` only after significant gameplay, UI, or multi-system changes (not on minor edits).
4. **Proximity Trigger Gate:** Ensure landmark stations have generous interaction radii matching their physical mesh dimensions (e.g. 20m for large arenas like WWE WrestleColosseum).
5. **Orientation Gate:** Character models facing directions must point `+Z` towards each other (`Math.atan2(dx, dz)`).

---

## 📦 Dependency & Tooling Policy

- Prefer Web Audio API synthesis over multi-megabyte sound libraries.
- Prefer Kenney CC0 low-poly assets with instancing and caching.
- Do not add heavy external libraries without prior evaluation of browser runtime impact.
