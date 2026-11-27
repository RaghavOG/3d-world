# Decision 09: glTF/GLB Asset Pipeline (Kenney CC0 Kits) & Infinite Chunk Streaming

- **Date:** 2026-11-27
- **Status:** Accepted & In Implementation
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Architectural Shift

The user provided key technical guidance:
1. **Transition to Industry-Standard glTF/GLB Assets**:
   - Utilize open-source **Kenney 3D GLB Asset Kits** (CC0 Public Domain).
   - Low-poly, highly optimized, web-ready 3D models (Car Kit, City Commercial Kit, Nature Kit, Roads Kit) engineered specifically for WebGL/Three.js runtime efficiency.
2. **"Don't try to build the whole city first" Principle**:
   - Focus on **one realistic, polished street slice**:
     - 1 Realistic Road with markings & sidewalks.
     - 1 Beautiful Car with headlights, physics, and cockpit seating.
     - 1 Player with smooth third-person camera & realistic shadows.
     - Refined cinematic lighting and post-processing/fog.
3. **Endless / Infinite World Chunk Streaming**:
   - Replace the enclosed 60m box with an **Infinite Road Chunk Streamer**.
   - As the player drives or walks, chunks spawn dynamically in front of the camera and recycle behind the player, allowing **infinite continuous driving** without hitting walls or boundaries.

---

## 2. Technical Implementation Architecture

### A. Three.js `GLTFLoader` with DRACO Compression
- Integrated into `src/games/world/AssetLoader.ts`.
- Asynchronously caches loaded GLB scenes in an in-memory dictionary.
- Clones meshes efficiently via `SkeletonUtils.clone` or instancing to maintain high FPS and low memory footprint.

### B. Infinite Chunk Streaming (`ChunkManager.ts`)
- The road is divided into segments (e.g. 40m length per chunk).
- A pool of 6–8 active chunks are maintained in memory:
  - When the player enters chunk $N$, chunk $N-3$ is recycled and moved ahead to $N+3$.
  - Props (trees, lamps, buildings, road stripes) are attached to chunk coordinates.
  - Generates infinite straightaways, gentle highway curves, and intersections.
