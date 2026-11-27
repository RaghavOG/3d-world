# Phase 11: Phase 1 Physics & Collision Integration (Rapier 3D), Zero-Stutter Chunk Queue, and Car Mute Controls

- **Status:** Completed
- **Architecture Philosophy:**
  *"Integrate production-grade WebAssembly physics (Rapier 3D) without rewriting existing systems. Use rigid bodies and simplified box/cylinder colliders to enforce physical environment boundaries, time-sliced chunk queues to eliminate driving hitches, and warm audio filtering with one-click mute controls."*

---

## 1. What Other Open-World Driving Games Do to Eliminate Lag
Open-world games (GTA, Cyberpunk, Forza, and browser WebGL games) avoid frame stutter through 3 techniques:
1. **Time-Sliced Chunk Generation:**
   Instead of generating 4+ chunks synchronously in a single frame when crossing a boundary (which creates 40-80ms hitches), generation is queued and processed at **at most 1 chunk per frame** during idle time.
2. **Predictive Lookahead Buffering:**
   Velocity vectors predict where the car will be 5 to 10 seconds ahead. When driving at high speeds, chunks 500m+ down the avenue are pre-allocated before the car ever gets near them.
3. **Geometry & Material Sharing:**
   Road, crosswalk, sidewalk, and stripe geometries are allocated once in memory upon initialization and shared across all road chunks rather than reallocated on every frame.

---

## 2. Systems Implemented in Phase 1

### A. Physics Architecture (`/src/games/world/physics`)
1. **`PhysicsWorld.ts`:**
   - Singleton wrapping `@dimforge/rapier3d-compat` running on WebAssembly.
   - Fixed 60Hz physics timestep step loop with capped delta to prevent tunneling during frame drops.
2. **`CollisionSystem.ts`:**
   - Manages static colliders for the infinite city.
   - Registers static cuboid colliders for buildings (14m x 18m x 14m) and static cylinder colliders for tree trunks (radius 0.45m, height 3.2m).
   - Automatically unregisters and frees rigid bodies when distant chunks are recycled.
   - Adds permanent static barriers for central entertainment landmarks (WWE Colosseum, Cyber Arcade, Grand Chess).
3. **`VehiclePhysics.ts`:**
   - Dynamic chassis rigid body (mass: 1350 kg) with box collider (2.2m x 0.9m x 4.4m).
   - Realistic forward acceleration thrust, reverse torque, and braking force.
   - Lateral tire grip calculation: cancels lateral drift during standard driving, but reduces grip to `3.2` when `Space` (Handbrake) is held for controlled power slides and drifts.
   - Aerodynamic drag ($F_{drag} = -\frac{1}{2} C_d v |v|$).
   - Rotation locked on pitch/roll (`enabledRotations(false, true, false)`) to prevent flipping upside down while enabling smooth yaw steering.
4. **`PlayerPhysics.ts`:**
   - Dynamic upright capsule collider (height: 1.8m, radius: 0.4m) with locked pitch/roll/yaw rotations.
   - Prevents player from walking through buildings, trees, stadium walls, or vehicles.
   - Natural gravity and jumping impulse.

### B. Smooth Chunk Queue & Zero Allocation Stutter
- Replaced per-chunk geometry creation with shared pre-allocated geometries (`PlaneGeometry`, `BoxGeometry`).
- Added predictive lookahead buffering and `processChunkQueue()` in `ChunkManager.ts` that limits chunk spawning to 1 chunk per frame max.

### C. Car Audio Mute Toggle & Warm Lowpass Filter
- Replaced harsh 0.12 gain raw sawtooth buzzer with a warm triangle oscillator and lowpass `BiquadFilterNode` (cutoff 160Hz to 440Hz).
- Added `soundEngine.toggleCarMute()` and `isCarMuted`.
- Added visible top-left HUD button and `[M]` keyboard shortcut to mute/unmute the car engine instantly.
