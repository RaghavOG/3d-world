# OmniPlay 3D — Issues & Resolution Tracking

This document tracks all identified issues, bug fixes, visual upgrades, and architectural enhancements across OmniPlay 3D.

---

## 🎯 Active Sprint Status: Phase 13 (Autonomous Road Navigation & District Architecture)

- [x] **Issue 1: Inverted Arrow Steering (Left $\leftrightarrow$ Right Swapped)**
  - *Symptom:* Pressing the Left Arrow key turned the sports car right, and Right Arrow turned it left.
  - *Root Cause:* In `VehiclePhysics.ts`, steering angle was assigned directly to positive steer input in a right-handed Three.js coordinate system where $+Z$ is forward.
  - *Fix:* Inverted `steerAngle` assignment: `this.steerAngle = -steerInput * this.maxSteerAngle;`. Verified Left steers Left, Right steers Right.

- [x] **Issue 2: NaN Speedometer on High-Impact Collision & Stuck Vehicle**
  - *Symptom:* Colliding with buildings or barriers resulted in the speedometer displaying `NaN KM/H` and the vehicle becoming permanently unresponsive.
  - *Root Cause:* Rapier contact normal zero division when body velocity collapsed, causing NaN propagation into linear velocity and rotation quaternions.
  - *Fix:* Added `Number.isFinite()` guards on linear velocity, speed ratio, and quaternions in `VehiclePhysics.ts`. Added reverse torque from dead stop (`throttle < 0 && speed < 1.0`). Added `[R]` key in `LoungeWorld.ts` to instantly respawn the vehicle onto the nearest road lane.

- [x] **Issue 3: Pitch-Black Box Monolith Buildings**
  - *Symptom:* Minigame stations (WrestleColosseum, Bowling, Stacker) were rendered as giant pitch-black monolith boxes.
  - *Root Cause:* Early placeholder box meshes with unlit/black materials were not updated when the world shifted to modern city styling.
  - *Fix:* Overhauled `buildGameBuildings()` in `LoungeWorld.ts` with modern off-white stone facades (`0xf8fafc`), dark granite plinths, illuminated glass storefronts, cantilevered roof canopies with neon trims, and Roman-Cyber limestone colosseum styling for WWE WrestleColosseum.

- [x] **Issue 4: Connect 4 Visual Polish & Color Upgrade**
  - *Symptom:* Connect 4 rack had generic dark styling with low contrast.
  - *Root Cause:* Default dark gray materials lacked standard arcade identity.
  - *Fix:* Updated `Connect4_3D.ts` with the iconic electric blue rack (`0x2563eb`), radiant yellow/red tokens, tabletop neon ring, and dedicated studio spotlights.

- [x] **Issue 5: Player Spawning Inside Central Fountain**
  - *Symptom:* On initial load or page reload, player spawned in the middle of the town square fountain water.
  - *Root Cause:* Default spawn coordinates were `(0, 0, 14)` inside the fountain radius.
  - *Fix:* Relocated spawn to the Scenic Grand Highway Overlook at `(5.8, 0, 160.0)` with the sports car parked alongside at `(3.6, 0, 160.0)` framing the highway gantry billboard at $Z = 180\text{m}$.

- [x] **Issue 6: Gaming Hubs Clustered at Central Plaza**
  - *Symptom:* All 8 games were packed within 25m of each other around the central fountain.
  - *Root Cause:* Hardcoded station coordinates in initial prototype.
  - *Fix:* Dispersed all 8 stations across the $280\text{m} \times 280\text{m}$ metropolitan grid:
    - North Colosseum: WWE WrestleColosseum `(0, 0, -85)`, 8-Ball Billiards `(0, 0, -125)`
    - West Cyber District: 3D Cyber Arcade `(-75, 0, -35)`, 3D Tower Stacker `(-35, 0, -80)`
    - East Tabletop Boardwalk: 3D Connect 4 `(75, 0, -35)`, Air Hockey `(35, 0, -80)`, Bowling `(75, 0, 45)`
    - Southwest Leisure: Grand Chess Pavilion `(-75, 0, 45)`
    - Central Plaza: At `(0, 0, 0)` with navigational direction obelisks pointing to each district.

- [x] **Issue 7: Overlapping HUD Banners & Audio Leaks on Unmount**
  - *Symptom:* "Enter Sports Car [F]" banner overlapped with building interaction cards. Sound engine oscillators continued playing after scene unmount.
  - *Root Cause:* Missing banner priority/z-indexing; missing cleanup calls in `LoungeWorld.destroy()`.
  - *Fix:* Added `soundEngine.stopCarEngine()` and `soundEngine.setTireScreech(false)` to `destroy()`. Cleaned up HUD proximity banner hierarchy.

- [x] **Issue 8: Autodrive Moving in Circular Direction & Not Detecting Roads**
  - *Symptom:* Pressing `[C]` (Autodrive) causes the car to spin in endless circular orbits offroad when away from the central axis.
  - *Root Cause:* Autodrive was hardcoded to assume North-South lanes were only at $X = \pm 4.4$. When anywhere else in the city, lateral error became 70m+, locking the steering to maximum deflection (-0.6) and creating circular runaway.
  - *Fix:* Implemented dynamic road lane detection using `getAllRoadLanes()` (aggregating chunk lanes from `trafficManager.extractWorldLanes()` plus permanent highway spines). Replaced open-loop steering with Pure Pursuit lookahead path tracking: targets adaptive lookahead point $\vec{P}_{\text{target}}$ along the lane centerline, converts to vehicle local space, and computes curvature $\kappa = \frac{2 \cdot x_{\text{local}}}{L_d^2}$. Eliminates circular runaway, follows road curves, navigates intersections, and moves strictly on asphalt.

- [x] **Issue 9: Updating Phase & Decision Files**
  - *Symptom:* `phases/` and `decisions/` folders stopped at Phase 12 / Decision 12.
  - *Fix:* Created `decisions/13-decision.md` and `phases/13-phase.md` documenting the open-world district redistribution, architectural overhaul, and road-aware autonomous autodrive engine.

- [x] **Issue 10: Git Commit & Remote Repository Sync**
  - *Symptom:* Code changes uncommitted to git repository.
  - *Fix:* Staged and committed all verified improvements with descriptive commit messages (strictly observing the policy to never mention external reference repo names) and pushed to remote `origin/main`.
