# CLAUDE.md — OmniPlay 3D / Agentic Open World

Welcome to **OmniPlay 3D**, an immersive 3D open-world city driving and multi-game arcade platform built with **Next.js 15 (App Router)**, **Three.js**, **Rapier 3D Physics**, and **Tailwind CSS**.

---

## 🎯 Project Overview & Philosophy

OmniPlay 3D fuses open-world city exploration with interactive gaming districts inspired by curated open-world RPG universes:
- **Curated Thematic Districts:** Central Plaza, Colosseum Combat Zone, Cyber Gaming Arcade, Tabletop Pavilions, and Financial/Commercial District.
- **Physics-Driven Vehicles & Avatars:** High-performance Rapier 3D rigid bodies, suspension/drift vehicle physics, capsule player controllers.
- **Autonomous Road & Traffic Simulation:** Kinematic AI vehicles navigating multi-lane road graphs with traffic light signal towers.
- **Seamless Minigame Transitions:** Walk or drive up to any building/arena, receive contextual entrance prompts (`[E] to Enter`), and launch into high-framerate 3D minigames.
- **Real-World Live Synchronizations:** Celestial day/night sky cycle linked directly to Indian Standard Time (IST, UTC+5:30).

---

## 🛠 Tech Stack & Architecture

- **Framework:** Next.js 15.5+ (React 19, TypeScript strict mode)
- **3D Engine:** Three.js (WebGL2, PBR MeshStandardMaterial, ACESFilmic Tone Mapping, Directional & Ambient Sky Lighting)
- **Physics Engine:** `@dimforge/rapier3d-compat` (WASM physics, dynamic vehicle rigidbodies, static chunk colliders, raycast wheels)
- **Styling & UI:** Tailwind CSS, Lucide React, Glassmorphism design system
- **Audio:** Custom Web Audio API synthesizer (`src/lib/soundEngine.ts`) — 0 KB external audio asset footprint
- **3D Assets:** Kenney CC0 low-poly models (GLTF/GLB) with dynamic mesh caching and shadow caster optimizations

---

## 📁 Directory Structure

```
├── .github/              # CI/CD workflows, Dependabot, and issue templates
├── .vscode/              # Editor extensions, settings, and debugger configurations
├── public/               # Static assets, Kenney GLB models, and PWA manifests
│   └── models/           # Modular 3D assets (buildings, vehicles, vegetation, props)
├── src/
│   ├── app/              # Next.js App Router (page.tsx, layout.tsx, globals.css, API routes)
│   ├── components/       # React UI overlays (HUD, minimap, city map modal, game canvases)
│   ├── games/            # Modular 3D game engines
│   │   ├── connect4/     # 3D Connect 4 (gravity physics, Minimax AI, neon win beams)
│   │   ├── tictactoe3d/  # 3D Cyber Arcade Tic-Tac-Toe (Minimax AI, metallic pieces)
│   │   ├── wwe/          # 3D WWE Combat Arena (jab/kick animations, finisher slam, fighter AI)
│   │   └── world/        # Open-World City Engine
│   │       ├── physics/  # Rapier 3D world, vehicle physics, player physics, collision system
│   │       ├── traffic/  # Autonomous vehicle AI, lane steering, intersection stop logic
│   │       ├── AssetLoader.ts       # Cached GLB loader and model instancer
│   │       ├── ChunkManager.ts      # 2D grid chunk streamer with LOD distance pruning
│   │       ├── CityGenerator.ts     # Procedural building setback placement & neon beacons
│   │       ├── LoungeWorld.ts       # Master 3D open-world scene coordinator
│   │       ├── RoadGenerator.ts     # Road tiles, 4-way intersections, cantilever traffic signals
│   │       ├── VoxelAvatar.ts       # Animated humanoid avatar with punch/kick extensions
│   │       └── VoxelVehicle.ts      # Stylized drivable sports car model
│   └── lib/              # Types, sound synthesizer, leaderboard storage, utilities
├── .gitignore            # Git exclusions (including temporary reference repositories)
├── .npmrc                # Strict npm configuration
├── .node-version         # Node runtime version pin (>= 22.0.0)
└── tsconfig.json         # Strict TypeScript compiler options
```

---

## 🚀 Key Commands

### Development
```bash
npm run dev           # Start Next.js development server on http://localhost:3000
```

### Production Build & Linting
```bash
npm run build         # Production compile, type checking, and page prerendering
npm run start         # Start production server
npm run lint          # Run ESLint validation
```

---

## 🎨 3D World & District Design Guidelines

When extending or designing world districts:
1. **Curated District Layouts:** Every district must have a distinct purpose, visual identity, and landmark building (e.g. WWE WrestleColosseum, Cyber Arcade, Connect 4 Pavilion).
2. **Pedestrian & Vehicle Access:** Ensure entrance portals are placed adjacent to roads and sidewalks with visible neon entrance decals on the ground (`y = 0.05`).
3. **Collision Bounds:** Always register simplified static colliders (`PhysicsWorld.createStaticBox` / `createStaticCylinder`) in `CollisionSystem.ts`. Never use complex per-triangle mesh colliders for static scenery.
4. **Lighting & Shadows:**
   - Keep dynamic shadow casting restricted to the sun directional light and main player chassis.
   - Props, streetlights, and distant building proxies should receive shadows or use emissive neon strips, avoiding expensive multi-point light overhead.
5. **Contextual Interactions:**
   - Follow the `StationData` schema: provide `id`, `title`, `position`, `entrancePosition`, and `triggerRadius` (e.g. 18m–22m for large arenas, 12m–14m for pavilions).
   - Show clear floating HUD interaction banners (`[E] to Enter`, `[F] to Drive`).

---

## 🥊 Combat & Minigame Standards

1. **Character Facing:** In Three.js, character models face `+Z`. Use planar angle math `Math.atan2(dx, dz)` rather than `lookAt()`, which turns character backs to each other.
2. **Delta Time Clamping:** Always clamp frame deltas in animation loops (`Math.min(delta, 0.05)`) to prevent physics explosions when users switch browser tabs.
3. **Minimax & AI Heuristics:** Minigame AI must support configurable difficulty (`easy`, `medium`, `hard`) with sub-500ms decision latency so UI feels responsive.
4. **Sound Effects:** Trigger sound events through `soundEngine` (`playPunch()`, `playKick()`, `playFinisher()`, `playPlace()`, `playThud()`).

---

## 🔒 Safety & Git Conventions

- Never commit temporary reference clones or external archives.
- Use Conventional Commits (`feat:`, `fix:`, `perf:`, `refactor:`, `docs:`).
- Verify `npm run build` exits with code 0 before concluding any major phase.
