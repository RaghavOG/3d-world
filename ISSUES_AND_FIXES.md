# OmniPlay 3D — Issues & Resolution Tracking

This document tracks all identified issues, bug fixes, visual upgrades, and architectural enhancements across OmniPlay 3D.

---

## 🎯 Active Sprint Status: Phase 16 (Car Garage & Physics Rewrite, Solid World, WWE Combat Overhaul & Online Play)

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
  - *Fix:* Created `decisions/13-decision.md`, `decisions/14-decision.md`, `phases/13-phase.md`, and `phases/14-phase.md` documenting all milestones, spatial distributions, and responsive mobile architecture.

- [x] **Issue 10: Git Commit & Remote Repository Sync**
  - *Symptom:* Code changes uncommitted to git repository.
  - *Fix:* Staged and committed all verified improvements with descriptive commit messages (strictly observing the policy to never mention external reference repo names) and pushed to remote `origin/main`.

- [x] **Issue 11: Mobile Layout Overlaps, Portrait Camera Clipping & Missing Touch Gamepad**
  - *Symptom:* On mobile screens ($360\text{px} - 420\text{px}$), top header navbar, quick controls, and minimap collided. The "Enter & Drive Sports Car" banner sat right on top of other buttons. Players had no on-screen touch pedals/controls, and the portrait camera FOV cropped the view.
  - *Fix:*
    1. **De-Cluttered Top Header:** In `Navbar.tsx` and `WorldCanvas.tsx`, replaced wide text buttons with compact icon-only toolbars (`Map` and `Sound`) docked at `top-14 left-2.5`, keeping top telemetry completely clear of the minimap and clock.
    2. **Lower Thumb Action Button:** Relocated the mobile "Drive Car" action button to the bottom-right action zone (`bottom-20 right-4`), completely eliminating the top header overlap shown in the screenshot.
    3. **Complete On-Screen Touch Gamepad:** Upgraded `VirtualJoystick.tsx` to Pointer Events. Added a dedicated mobile driving console with `GAS` pedal, `Brake/Reverse` pedal, `Drift` handbrake, and utility toggles (`Auto`, `Reset`, `Exit`), plus on-foot `JUMP` button.
    4. **Dynamic Portrait Aspect Ratio FOV Compensation:** Updated `onResize` in `LoungeWorld.ts` to dynamically scale vertical FOV up to $84^\circ$ when aspect ratio $< 1.0$, preventing character model clipping and framing the world naturally in portrait orientation.
    5. **Scalable Percentage Minimap:** Switched `CityMinimap.tsx` to percentage-based coordinates ($0\text{–}100\%$) across the $220\text{m}$ city district grid, sizing radar to `92px` on mobile and `120px` on desktop.

- [x] **Issue 12: Walking Animation Malfunction Upon Exiting Sports Car**
  - *Symptom:* When players dismounted the sports car (`[F]`), the walking animation stopped working. When moving on foot with WASD or joystick, the avatar glided stiffly with arms and legs frozen in an airborne leap pose.
  - *Root Cause:*
    1. Dismount vehicle elevation offset placed the avatar slightly above $y=0$, setting Rapier translation to $y \approx 1.25\text{m}$.
    2. `PlayerPhysics.ts` ground detection had an overly strict ceiling (`pos.y <= 1.05m`), causing `isGrounded` to evaluate to `false` permanently (even on curbs or sidewalks).
    3. In `LoungeWorld.ts`, `!isGrounded` was passed as `isJumping` to `avatar.update()`.
    4. In `VoxelAvatar.ts`, `if (isJumping)` was placed after `if (isMoving)`, completely overwriting the walking arm/leg sinusoidal oscillation with the static jump pose.
    5. `setSittingPose(false)` did not reset `walkTime`, leaving a discontinuous phase jump, and avatar heading was not aligned with vehicle yaw upon exit.
  - *Fix:*
    1. In `VoxelAvatar.ts`, restructured locomotion into a mutually exclusive state hierarchy (`if (isJumping) ... else if (isMoving) ... else ...`) with smooth `lerp` transitions.
    2. Fully reset all limb rotations, positions, combat flags, and `walkTime = 0` in `setSittingPose(false)`.
    3. In `PlayerPhysics.ts`, expanded ground detection ceiling to `pos.y <= 1.45m` and `Math.abs(linvel.y) < 0.6` to accommodate sidewalks and curbs, and explicitly set `isGrounded = true` in `setPosition()`.
    4. In `LoungeWorld.ts`, snapped dismount coordinate cleanly to `exitPos.y = 0`, aligned avatar rotation to `carYaw`, cleared lingering inputs, and upgraded movement heading interpolation to shortest-arc angle difference wrapping.

- [x] **Issue 13: Car Could Be Entered From Anywhere & Only One Car Existed**
  - *Root Cause:* `toggleDriveMode()` had no proximity check.
  - *Fix:* Enter requires a car within 5.5 m and boards the nearest of four cars; the HUD names the car and the Drive button is disabled when none is near.

- [x] **Issue 14: Unrealistic Acceleration & Sticky Car Physics**
  - *Root Cause:* 34 m/s^2 launch (0-100 in under a second), velocity overwritten each frame, and Rapier contact friction silently removing ~4 m/s^2 and grabbing walls.
  - *Fix:* Rewrote `VehiclePhysics.ts` (gears, throttle ramp, bicycle steering, capped lateral friction, CCD, zero contact friction). Roadster now does 0-100 in 3.9 s.

- [x] **Issue 15: Walking Through Houses**
  - *Root Cause:* Chunks built before Rapier loaded had no colliders; building colliders were a fixed 14 m regardless of model size; stale invisible colliders sat at old coordinates.
  - *Fix:* Colliders from real GLB bounds, chunk rebuild after physics init, stale colliders removed, station footprints added.

- [x] **Issue 16: WWE Animations & Multiplayer**
  - *Fix:* New jointed avatar with keyframed combat clips, impact-frame damage, AI difficulty levels, and host-authoritative WebRTC online play via room code or invite link.

- [ ] **Open:** manual two-browser online test, visual check of GLB car scale, TURN server for strict networks, rewrite `tests/vehicle-physics.test.mjs`, instancing and geometry disposal for chunks.
