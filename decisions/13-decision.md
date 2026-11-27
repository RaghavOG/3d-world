# Decision 13: Road-Aware Pure Pursuit Autodrive Engine & Multi-District Spatial Architecture

## Context
Following the deployment of Phase 12 (2D infinite chunk streamer), the user identified critical issues:
1. **Autodrive Circular Runaway & Lack of Road Awareness:** When activated away from the central axis (e.g. in West or East districts), Autodrive assumed North-South roads only existed at $X = \pm 4.4$. The resulting 70m+ lateral error pinned steering to hard lock (-0.6), sending the vehicle into continuous offroad circular orbits.
2. **Game Hub Clustering:** All 8 games were packed within 25m of each other around the central fountain, negating the open-world driving experience.
3. **Visual Deficiencies:** Station buildings appeared as pitch-black monolith boxes; player spawned inside the town square fountain water.
4. **Project Governance:** Requirement to maintain the `phases/` and `decisions/` architectural records and track all resolved issues in `ISSUES_AND_FIXES.md`.

## Decisions Made
1. **Implemented Road-Aware Pure Pursuit Autodrive (`LoungeWorld.ts`):**
   - Implemented `getAllRoadLanes()` aggregating dynamic chunk road lanes from `trafficManager.extractWorldLanes()` along with permanent Grand Highway and Cross Avenue spines.
   - Replaced static axis checks with real-time lane acquisition: projects the car's 3D coordinates onto road segments, scoring lanes by proximity ($d$) and heading alignment ($\vec{F} \cdot \vec{d}_{\text{lane}}$).
   - Replaced open-loop PD steering with **Pure Pursuit Curvature Tracking**: computes an adaptive lookahead point $\vec{P}_{\text{target}}$ ($5.0\text{m} + 0.35 \cdot v$) along the lane centerline, converts it to car local coordinates $(x_{\text{local}}, z_{\text{local}})$, and computes curvature $\kappa = \frac{2 \cdot x_{\text{local}}}{L_d^2}$. This mathematically guarantees asymptotic lane convergence with **zero circular runaway**.
   - Added forward traffic car proximity sensing to automatically decelerate or brake when approaching traffic.
   - Enhanced `resetCarToRoad()` (`[R]` key): locates the nearest road lane on the entire map and places the vehicle onto the lane centerline facing traffic direction.

2. **Spatial Redistribution Across Thematic City Districts:**
   - Dispersed all 8 stations across the $280\text{m} \times 280\text{m}$ metropolis:
     - **North Colosseum District:** `WWE WrestleColosseum` at `(0, 0, -85)`, `8-Ball Billiards` at `(0, 0, -125)`.
     - **West Cyber District:** `3D Cyber Arcade` at `(-75, 0, -35)`, `3D Tower Stacker` at `(-35, 0, -80)`.
     - **East Tabletop Boardwalk:** `3D Connect 4` at `(75, 0, -35)`, `Air Hockey` at `(35, 0, -80)`, `Bowling` at `(75, 0, 45)`.
     - **Southwest Leisure:** `Grand Chess Pavilion` at `(-75, 0, 45)`.
     - **Central Plaza:** Directional guide obelisks at $r = 18.5\text{m}$ pointing to each district.
     - **South Scenic Grand Highway:** Relocated player spawn to `(5.8, 0, 160.0)` with parked Roadster beside at `(3.6, 0, 160.0)` framing the overhead welcome billboard.
   - Expanded `WorldMapModal.tsx` coordinate normalization span to $280\text{m}$ ($X, Z \in [-140\text{m}, +140\text{m}]$), ensuring all station pins and fast-travel buttons fit without viewport clipping.

3. **Architectural Facades & Station Aesthetics:**
   - Overhauled `buildGameBuildings()`: replaced black boxes with off-white architectural stone facades (`0xf8fafc`), dark granite plinths, illuminated storefronts, cantilever roof canopies with neon trims, and Roman-Cyber Colosseum stone.
   - Upgraded `Connect4_3D.ts` with iconic electric blue frame (`0x2563eb`), radiant yellow/red tokens, and tabletop neon ring.

4. **Verification Protocol:**
   - Added automated QA verification suite in `tests/vehicle-physics.test.mjs` (22/22 tests passing) covering multi-district road detection and Pure Pursuit convergence.
