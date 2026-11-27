# Decision 12: 2D Grid Infinite Chunk Streamer, Road Graph & Procedural City Modules

## Context
Following the completion of Phase 1 (Rapier physics & collisions), the user commanded: "go for next phase".
Phase 2 (Chunk-based infinite world) and Phase 3 (Procedural roads & buildings) require:
1. Transitioning from a 1D Z strip to a full 2D grid world of 80m x 80m tiles.
2. Generating a connected road network with lanes and intersections.
3. Placing buildings with realistic set-backs so they never spawn on roads.
4. Spawning environment props (trees, lamps, parked cars) with Rapier static colliders.
5. Deterministic seeded generation so coordinates (X, Z) remain persistent.

## Decisions Made
1. **Created Modular Architecture:**
   - `src/games/world/RoadGenerator.ts`: Generates road geometry, lane markings, zebra crossings, and directed `RoadLane` graph nodes.
   - `src/games/world/CityGenerator.ts`: Handles procedural placement of Kenney GLB buildings and Rapier static box colliders.
   - `src/games/world/EnvironmentSpawner.ts`: Spawns curbside props, elevated trees, lamps, parked cars, and trunk colliders.
   - `src/games/world/ChunkManager.ts`: Refactored to manage a 2D grid of 80m x 80m chunks with deterministic PRNG seeding.
2. **Updated CollisionSystem for 2D Keys:**
   - Updated collider registry to use string keys `${cx},${cz}` for automatic memory cleanup upon chunk despawn.
3. **Integrated 2D Player Velocity Lookahead in LoungeWorld:**
   - Updated `LoungeWorld.updateDriving` and `updateWalking` to feed 2D coordinates `(playerX, playerZ)` and velocity vectors `(speedX, speedZ)` to `ChunkManager`.
