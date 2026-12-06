# OmniPlay 3D — Deep-Dive Engineering, World Streaming & Vehicle Physics Reference

This document provides a complete technical breakdown of how **OmniPlay 3D** is engineered: the custom browser engine stack, where 3D models come from, how graphics are streamed and culled for an endless city, how mobile bandwidth and GPU budgets are protected, and the exact mathematics and file locations for vehicle speed, braking, drifting, collisions, and model movement.

---

## 1. Are We Using a Game Engine?

**No monolithic commercial game engine** (such as Unity, Unreal Engine, or Godot) is used. OmniPlay 3D is a **custom browser-native engine** built on top of **Next.js 15 + React 19 + TypeScript**, composing specialized libraries:

| Subsystem | Technology / Package | Role in OmniPlay 3D |
| :--- | :--- | :--- |
| **3D Rendering** | `three` (`^0.170.0`) | WebGL scene graph, PBR materials, ACES Filmic tone mapping, `PCFSoftShadowMap` shadows, and camera projection. |
| **Physics Engine** | `@dimforge/rapier3d-compat` (`^0.21.0`) | Rust rigid-body physics engine compiled to **WebAssembly (WASM)** with Continuous Collision Detection (CCD). |
| **Open-World Coordinator** | `src/games/world/LoungeWorld.ts` | Owns the main `requestAnimationFrame` loop, input state, day/night sky cycle, chunk streaming, traffic, NPCs, and camera. |
| **Minigame Engine Base** | `src/games/GameEngine.ts` | Shared base class for standalone 3D minigames (`wwe`, `connect4`, `tictactoe3d`). |
| **Multiplayer** | `peerjs` (`1.5.5`) | WebRTC peer-to-peer rooms and join codes (`src/lib/netplay.ts`). |
| **Audio** | Web Audio API + `.mp3` clips | Procedural sound synthesis (`src/lib/soundEngine.ts`) plus vehicle audio in `public/assets/audio/`. |
| **Persistence** | `@prisma/client` | Leaderboard and score persistence via Next.js API routes. |

---

## 2. Where the 3D Models Come From (Hybrid Asset + Procedural Pipeline)

All 3D visuals come from a **hybrid pipeline** combining pre-made low-poly assets with code-generated (procedural) Three.js geometry.

### A. Pre-Made CC0 Assets (`public/assets/`)
Loaded and cached by `AssetLoader` (`src/games/world/AssetLoader.ts`):

* **City Buildings (`.glb` via `GLTFLoader`):**
  * `public/assets/buildings/building-a.glb` through `building-e.glb` (~95–128 KB each)
  * Shared palette texture: `public/assets/buildings/Textures/colormap.png` (`11 KB`)
* **Nature & Props (`.glb` / `.obj`):**
  * `tree_blocks.glb`, `tree_default.glb`, `tree_blocks_fall.glb` (~9–18 KB each)
  * `light-curved.glb`, `light-square-double.glb` (~9 KB each)
  * `public/assets/props/vergemarker.obj` (`3 KB`)
* **Vehicles (`.glb` & `.obj`):**
  * `sedan-sports.glb`, `suv-luxury.glb`, `police.glb`, `race-future.glb` (~173–195 KB each) sharing `public/assets/vehicles/Textures/colormap.png` (`12 KB`)
  * `roadster.obj` (`50 KB`), `roadster_wheel.obj` (`32 KB`), `roadster_map.jpg` (`115 KB`)
* **NPCs:** `character-a.glb`, `character-b.glb` (`113 KB` each)

### B. Procedural Models (Generated in TypeScript)
* **Player & Combat Avatars (`src/games/world/VoxelAvatar.ts`):** Built from hierarchical `THREE.BoxGeometry` groups (`torsoGroup`, `headGroup`, `leftArmGroup`, `rightArmGroup`, `leftLegGroup`, `rightLegGroup`) so limbs can be articulated smoothly for walking, sprinting, jumping, sitting in cars, and WWE combat moves without skeletal rigging overhead.
* **Procedural Vehicle Chassis (`src/games/world/VoxelVehicle.ts`):** Generates a fallback cyber-roadster body, cockpit, windshield, headlights/taillights, tire smoke spheres, and high-speed tracer streaks. When a `.glb` car is attached via `attachCustomModel()`, it normalizes the mesh to face `+Z`, scales it to `targetLength`, and seats the tires on `Y = 0`.
* **Landmark Game Hubs (`src/games/world/LoungeWorld.ts`):** Custom-built arena and pavilion meshes (such as the WWE WrestleColosseum cylinder, gold cornice, and HTML5 `<canvas>` billboards).
* **Lot Pads & Property Walls (`src/games/world/CityGenerator.ts`):** Shared box geometries for lot foundations, curbs, and perimeter walls.

---

## 3. How Graphics Are Loaded, Draw Distance & The Endless World

### A. Parallel Preloading & Synchronous Cloning (`src/games/world/AssetLoader.ts`)
1. **Background Parallel Stream:** `AssetLoader.preloadAll()` uses `Promise.allSettled(...)` to download all `.glb` files in parallel without blocking initial scene startup.
2. **Download Once, Cache in Memory:** Loaded models are stored in `this.cache` (`Map<string, THREE.Group>`).
3. **Zero-Network Cloning:** When city chunks spawn buildings or trees, `cloneModel(key)` clones the cached `THREE.Group` synchronously in memory, reusing the underlying geometries and materials instead of re-fetching files.
4. **Hot Upgrade:** Once `preloadAll()` completes, `chunkManager.refreshChunksWithAssets()` replaces any early placeholder geometry with the loaded `.glb` models.

### B. Draw Distance, Fog & Shadow Frustum (`src/games/world/LoungeWorld.ts`)
* **Camera Frustum (Line 115):** `new THREE.PerspectiveCamera(65, 1, 0.1, 700)` — renders geometry between **0.1 m** and **700 m**.
* **Atmospheric Horizon Fog (Line 367):** `new THREE.Fog(0x38bdf8, 120, 240)` — objects begin fading into the sky color at **120 m** and are 100% blended into the horizon at **240 m**, hiding chunk edges so distant blocks never appear to pop in abruptly.
* **Directional Shadow Map (Lines 318–327):** `1024 × 1024` shadow texture with `shadow.camera.far = 300`.

### C. How the Endless World Works (`src/games/world/ChunkManager.ts`)
The city is an **infinite procedural grid** with no static world map file:
1. **80 m × 80 m Chunks:** `chunkSize = 80.0` and `activeRadius = 2` maintain a **5 × 5 active grid** (`400 m × 400 m` skyline) around the player (`cx ± 2, cz ± 2`).
2. **Velocity-Based Predictive Lookahead (Lines 94–101):** When moving faster than `6 m/s` along X or Z, `ChunkManager` extends the active window `+1` chunk ahead of the velocity vector (`lookaheadX`, `lookaheadZ`) so roads load ahead of high-speed driving.
3. **Deterministic Seeded Hashing (`getChunkSeed`, Lines 59–63):** Every `(cx, cz)` grid coordinate is passed through a 32-bit `Math.imul` hash. The same coordinate **always** produces the exact same roads, buildings, trees, and lamps on every visit.
4. **Time-Sliced Queue (`processChunkQueue`, Lines 135–140):** Missing chunks are queued and built at most **1–2 chunks per frame**, preventing frame-rate hitches while driving fast.
5. **Memory & Collider Cleanup (Lines 104–118):** Distant chunks outside the window (except Core Downtown `|cx| <= 1 && |cz| <= 1`) are removed from the Three.js scene **and** their Rapier colliders are destroyed via `collisionSystem.unregisterChunkColliders(key)`.

---

## 4. Mobile & Low-Bandwidth Optimizations

1. **Tiny Shared-Palette Assets:**
   * All 5 city building `.glb` models share one **11 KB** `colormap.png`, and all GLB cars share one **12 KB** `colormap.png`.
   * Individual `.glb` files range from **9 KB to 195 KB** and are cached once per session in `AssetLoader`.
2. **Pixel Ratio Capping (`LoungeWorld.ts`, Line 224):**
   * `this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))` caps 3× Retina mobile screens at **1.5×**, cutting fragment shader pixel load by up to **75%**.
3. **Shared Buffers & Selective Shadows:**
   * `ChunkManager` and `CityGenerator` pre-allocate shared `PlaneGeometry`, `BoxGeometry`, and `MeshStandardMaterial` objects once in their constructors.
   * Shadow casting (`castShadow = true`) is enabled only on major silhouettes (buildings and vehicles), while `1024 × 1024` shadow maps keep GPU memory small.
4. **Dynamic Portrait FOV (`LoungeWorld.ts`, Lines 1333–1338):**
   * On portrait mobile viewports (`aspect < 1.0`), vertical FOV widens up to `84°` (`Math.min(84, Math.max(65, 65 / Math.max(0.65, aspect)))`) so narrow screens do not crop the vehicle or avatar.
5. **Pointer-Event Mobile Controls:**
   * Touch steering/walking uses `VirtualJoystick` with pointer capture alongside dedicated touch pedals (`GAS`, `Brake/Reverse`, `Drift`, `Auto`, `Reset`, `Exit`).

---

## 5. Where All Physics Code Lives (File Map)

| File | Responsibility |
| :--- | :--- |
| `src/games/world/physics/PhysicsWorld.ts` | Initializes Rapier 3D WASM (`gravity = -9.81 m/s²`), steps simulation (`delta` clamped to `0.05s`), and creates fixed/kinematic bodies. |
| `src/games/world/physics/CollisionSystem.ts` | Manages the `40,000m × 40,000m` ground collider, game hub building colliders (`registerStation`), and streaming chunk colliders (`registerChunkBuilding`, `registerChunkTree`, `unregisterChunkColliders`). |
| `src/games/world/physics/CarSpecs.ts` | Defines per-car tuning packages (`CAR_SPECS`: `Apex Roadster`, `Volt GT`, `Titan SUV`, `Interceptor`) — mass, top speed, boost speed, acceleration, grip, drift grip, wheelbase, gear count, and collider half-extents. |
| `src/games/world/physics/VehiclePhysics.ts` | Full vehicle dynamics engine: CCD rigid body, speed-sensitive steering, bicycle yaw rate, counter-steer drift assist, multi-gear torque curve, ABS/reverse braking, lateral tire grip, crash impact detection, and mesh roll/pitch sync. |
| `src/games/world/physics/PlayerPhysics.ts` | Capsule rigid body (`halfHeight = 0.5m`, `radius = 0.4m`, `mass = 75 kg`) for walking, jumping (`9.0 m/s`), and multi-elevation ground detection. |
| `src/games/world/LoungeWorld.ts` | Connects keyboard/touch/autodrive inputs to `VehiclePhysics` (`updateDriving`) and `PlayerPhysics` (`updateWalking`), updates wheel spin, tire smoke, brake lights, and trailing camera. |
| `src/games/world/VoxelVehicle.ts` | Visual movement of the car model: `updateWheelVisuals()` (wheel spin & front steering angle), `updateDriftSmoke()` (tire smoke + high-speed tracers), and `setBrakingState()` (taillight flare). |
| `src/games/world/VoxelAvatar.ts` | Procedural limb oscillation (walk `9.5 Hz`, sprint `15 Hz`, jump tuck, sitting pose, idle breathing, and combat moves). |

---

## 6. Deep Dive: Car Speed, Braking, Drifting & Model Movement

### A. Rapier Rigid Body Setup (`VehiclePhysics.ts`, Lines 53–85)
* **Continuous Collision Detection (`setCcdEnabled(true)`):** Cars reach `56–84 m/s` (`200–300+ km/h`). CCD prevents the collider from tunneling through thin building walls between frames.
* **Upright Yaw-Only Physics (`enabledRotations(false, true, false)`):** Pitch and roll are locked in Rapier so cars never flip onto their roofs during curb hits or high-speed turns; only yaw (`Y` rotation) is simulated physically.
* **Zero Contact Solver Friction (`setFriction(0)` + `CoefficientCombineRule.Min`):** Rapier's built-in surface friction is disabled so the ground and walls do not grab the car. All longitudinal and lateral tire forces are computed analytically in TypeScript.

### B. Speed, Gearbox, Throttle & Boost (`VehiclePhysics.ts`, Lines 142–233)
1. **Smooth Throttle Ramp (`Lines 147–149`):** Pressing gas ramps `throttleSmooth` at rate `5.0/s` (release at `9.0/s`) for progressive launch bite rather than an instant jolt.
2. **Multi-Gear Mapping (`Lines 196–205`):**
   * Normalized speed `ratio = clamp(vFwd / topSpeed, 0, 1.2)` is divided across `s.gears` (5 to 7 gears depending on `CarSpec`).
   * Moving up a gear triggers a **`0.13s` shift cut** (`shiftCut = 0.25`) and updates HUD `rpm` (`0.28` to `1.0`).
3. **Progressive Torque Curve (`Lines 212–218`):**
   $$\text{accel} = \text{peak} \cdot \max\left(0,\; 1 - \text{ratio}^{2.2}\right) \cdot \text{gearPull} \cdot \text{shiftCut} \cdot \text{throttleSmooth}$$
   * Nitro boost (`Shift` key / Boost) switches `topSpeed` from `s.maxSpeed` to `s.boostSpeed` and `peak` from `s.peakAccel` to `s.boostAccel`.
4. **Coasting Drag (`Lines 229–232`):** When no pedal is pressed, rolling resistance + quadratic aerodynamic drag slow the car:
   $$\text{resist} = 1.1 + 0.0011 \cdot v_{\text{fwd}}^2$$

### C. Braking, Reverse & Visual Taillights (`VehiclePhysics.ts`, Lines 220–243 & `LoungeWorld.ts`, Line 1702)
* **Forward Braking:** Pressing `S` / `Down` while moving forward (`vFwd > 1`) applies `-s.brakeDecel` (`20–30 m/s²` depending on the car) and clamps `newFwd` at `0` so braking never accidentally flips the car straight into reverse on the same frame.
* **Reverse Gear:** Once stopped or moving backward, negative throttle accelerates backward up to `-s.reverseMax` (`9–12 m/s`) using `0.55 * s.peakAccel * (1 - |vFwd| / reverseMax)`.
* **Handbrake (`Space`):** Multiplies forward speed by `1 - hb * dt` (`hb = 7.0` when straight, `0.35` when actively drifting so the car carries momentum through the slide).
* **Brake Lights (`VoxelVehicle.ts`, Lines 403–408):** `setBrakingState(throttle < 0 || handbrake)` boosts taillight emissive intensity from `1.4` to `3.5`.

### D. Steering, Bicycle Yaw & Drifting (`VehiclePhysics.ts`, Lines 152–268)
1. **Speed-Sensitive Steering (`Lines 153–157`):**
   $$\text{steerLimit} = \frac{s.\text{maxSteer}}{1 + (|v_{\text{fwd}}| / 32)^2}$$
   At low speed you get tight turning; at highway speed max wheel angle shrinks automatically for stability.
2. **Kinematic Bicycle Yaw Rate (`Lines 167–185`):**
   $$\text{yawRate} = \frac{v_{\text{fwd}} \cdot \tan(\text{steerAngle})}{s.\text{wheelbase}}$$
3. **Drift Entry & Retention (`Lines 160–164`):**
   * **Entry:** `handbrake && speedAbs > 7 && |steerInput| > 0.1`
   * **Retention:** Stays drifting while `speedAbs > 5` and either handbrake is held or slip angle exceeds `14°`.
   * **Counter-Steer Assist (`Lines 169–179`):** `yawRate` increases by `1.5×` (clamped to `±2.1 rad/s`). Once slip angle passes `0.6 rad` (`~34°`), `yawRate` into the slide smoothly tapers to `0` by `~48°` so keyboard and mobile players hold clean drifts instead of spinning out.
4. **Lateral Tire Grip (`Lines 246–252`):**
   * World velocity `(vx, vz)` is projected onto the car's forward `(fx, fz)` and left `(lx, lz)` axes after yawing.
   * Sideways speed `vLat` decays exponentially:
     $$\text{latDecay} = \text{clamp}\Big(v_{\text{lat}} \cdot \big(1 - e^{-\text{gripNow} \cdot dt}\big),\; -\text{latCap},\; +\text{latCap}\Big)$$
   * During normal driving `gripNow` uses `s.grip` (`9–13`); during a drift it drops to `s.driftGrip` (`2.4–3.4`), letting the rear naturally step out while Rapier preserves true world momentum.
5. **Drift Scoring (`Lines 255–267`):** When `driftAngle > 8°`, points accumulate continuously with a combo multiplier up to `5.0×`.

### E. Syncing Physics to the 3D Car Model (`VehiclePhysics.ts`, Lines 287–298 & `VoxelVehicle.ts`)
Every frame after Rapier's collision step:
1. **Position & Yaw:** `targetGroup.position` is copied from `this.body.translation()` (subtracting `halfY + 0.02` so tires sit flush on `Y = 0`), and `targetGroup.rotation.y = this.currentYaw`.
2. **Suspension Body Roll & Pitch:**
   * **Cornering Roll:** `rotation.z` leans smoothly toward `clamp(-yawRate * vFwd * 0.012, -0.12, 0.12)`.
   * **Accel/Brake Pitch:** `rotation.x` squats/dives toward `clamp(-accel * 0.0035, -0.05, 0.05)`.
3. **Wheel Spin & Front Steering (`VoxelVehicle.ts` `updateWheelVisuals`):** Wheels spin proportionally to `speed * delta` and front wheel mounts pivot to `steerAngle`.
4. **Drift Smoke & Speed Tracers (`VoxelVehicle.ts`, Lines 341–398):** Rear tires emit fading white smoke puffs while drifting (`|speed| > 4.5`), and cyan speed-streak tracers fade in above `22 m/s`.
5. **Trailing Chase Camera (`LoungeWorld.ts`, Lines 1734–1748):** Camera follow distance stretches dynamically with speed (`8.5m` up to `12.0m`) using frame-rate-independent exponential smoothing (`1 - exp(-camLerpRate * delta)`).
