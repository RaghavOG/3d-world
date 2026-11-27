# Phase 09: Realistic GLB Asset Pipeline, Focused Street Slice & Infinite World

- **Status:** In Progress
- **Architecture Philosophy:**
  *"Don't try to build the whole city first. Make one small realistic street + one car + one player + lighting + camera. Once that looks good, expand the world."*

---

## 1. Phase 09 Objectives

```
              REALISTIC CITY
                    │
       ┌────────────┼────────────┐
       ▼            ▼            ▼
   Buildings      Roads       Vehicles
       │            │            │
      GLB          GLB          GLB
       └────────────┬────────────┘
                    ▼
                 Three.js (GLTFLoader + PBR)
                    │
       ┌────────────┼────────────┐
       ▼            ▼            ▼
    Lighting     Physics     Animation
       └────────────┬────────────┘
                    ▼
              Browser Game
```

1. **Asset Pipeline:**
   - Integrate Kenney CC0 low-poly GLBs (`.glb` format) into `public/assets/`:
     - **Vehicles:** High-detail sports cars, sedans, trucks.
     - **Roads:** Modular asphalt straightaways, bends, intersections, crosswalks.
     - **Buildings:** Commercial facades, arcades, corner buildings.
     - **Props & Nature:** Trees, streetlights, fire hydrants.
2. **Focused Realistic Street Slice:**
   - 1 High-detail paved street section with PBR roughness/metalness textures.
   - 1 Controllable high-detail GLB car with real headlights and physics.
   - 1 Character model with smooth third-person follow camera and realistic shadows.
   - Realistic lighting: Directional sun with soft PCF shadow maps, ambient sky tint, and fog.
3. **Endless Chunk Streamer:**
   - As the player drives forward, road and building chunks stream infinitely in the direction of travel and recycle behind.
