# Decision 11: Phase 1 Rapier 3D Integration, Static Obstacle Colliders, Zero-Stutter Chunk Queuing, and Audio Mute

## Context
The user requested Phase 1 of an incremental open-world refactor:
1. Fix driving lag/micro-stutter and explain how real games achieve smooth chunk streaming.
2. Integrate Rapier 3D physics (`@dimforge/rapier3d-compat`) for proper vehicle movement and collision detection.
3. Stop the player and vehicle from passing through houses, trees, and environmental objects using simplified box/cylinder colliders.
4. Provide a mute button for the car engine sound and soften engine noise.
5. Do NOT rewrite the game from scratch; implement cleanly under modular architecture.

## Decisions Made
1. **Installed & Integrated Rapier 3D (`@dimforge/rapier3d-compat`):**
   - Built a modular physics suite under `src/games/world/physics/`: `PhysicsWorld`, `CollisionSystem`, `VehiclePhysics`, and `PlayerPhysics`.
2. **Simplified Static Colliders:**
   - Buildings use static box colliders (`cuboid`).
   - Trees use static cylinder colliders (`cylinder`).
   - Ground plane uses fixed cuboid collider at Y = 0.
   - Dynamic player avatar uses capsule collider (`capsule`) preventing walking through trees and buildings.
3. **Time-Sliced Chunk Generation & Geometry Reuse:**
   - Pre-allocated shared road, sidewalk, and stripe geometries in `ChunkManager` to eliminate GC allocation spikes.
   - Queued chunk instantiation to at most 1 chunk per animation frame with predictive velocity lookahead.
4. **Engine Audio Lowpass Filter & Mute Toggle:**
   - Routed engine audio through a lowpass `BiquadFilterNode` for deep engine rumble instead of buzzy high frequencies.
   - Added instant Mute toggle button to HUD and bound keyboard key `[M]`.
