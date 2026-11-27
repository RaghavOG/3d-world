# Phase 12: Phases 2 & 3 - 2D Grid Infinite World Streaming, Road Graph, & Procedural City Generator

- **Status:** Completed
- **Architecture Philosophy:**
  *"Transition the infinite streamer from a 1D corridor into a full 2D grid of 80m x 80m city block tiles. Connect roads into a navigable directed road graph, place commercial buildings with deterministic set-backs, and enforce zero-pop-in time-sliced streaming in all travel directions."*

---

## 1. Objectives Delivered in Phases 2 & 3

```
                    2D INFINITE CITY GRID
                             │
     ┌───────────────────────┼───────────────────────┐
     ▼                       ▼                       ▼
RoadGenerator           CityGenerator        EnvironmentSpawner
  - Road Graph            - Procedural          - Trees (Elevated)
  - Directed Lanes          Buildings           - Street Lamps
  - Intersections         - Set-Back Rules      - Parked Cars
  - Crosswalks            - Static Colliders    - Curb Margins
     │                       │                       │
     └───────────────────────┼───────────────────────┘
                             ▼
                      ChunkManager 2D
                  (80m x 80m Seeded Tiles)
                             │
                             ▼
                   Rapier Physics World
              (Real Collision Boundaries)
```

1. **Modular 2D Grid Streaming (`ChunkManager.ts`):**
   - Divided the world into configurable **80m × 80m** square city block chunks keyed by `(cx, cz)`.
   - Seeded deterministic pseudo-random generator: visits to `(cx, cz)` always yield identical layout.
   - Dynamic 2D concentric radius streaming: active radius of 3 chunks ($7 \times 7 = 49$ active chunk cells covering $560\text{m} \times 560\text{m}$ area around the player).
   - Time-sliced background generation queue processing 1 chunk per frame for steady 60 FPS.
2. **Road Graph & Markings (`RoadGenerator.ts`):**
   - Multi-lane North-South grand avenues ($18\text{m}$ width) at even `cx`.
   - East-West cross-streets ($14\text{m}$ width) at even `cz`.
   - 4-way intersections with pedestrian zebra crosswalks, stop lines, and intersection radius bounds.
   - Generates directed `RoadLane` and `RoadIntersection` data structures ready for Phase 6 traffic AI.
3. **Procedural City Generator (`CityGenerator.ts`):**
   - Places authentic Kenney GLB buildings (`building-a` through `building-e`) with random height variation ($15\text{m}$ to $22\text{m}$) and rotation facing the nearest road.
   - Strict setback constraints: buildings never spawn on roads or intersections.
   - Registers static box colliders in `CollisionSystem` for every building.
4. **Environment Spawner (`EnvironmentSpawner.ts`):**
   - Places trees along sidewalk borders with elevated canopies.
   - Spawns curved street lamps with night PointLights.
   - Places parked ambient cars in designated curbside parking spaces.
   - Registers static cylinder colliders for tree trunks.
