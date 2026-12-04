# OmniPlay 3D: Engineering Document

## 1. What we built

OmniPlay 3D is a browser game made of two parts:

1. **An open-world city** you walk or drive through. It has roads, traffic, NPCs, a day/night cycle tied to IST, and four drivable cars.
2. **Minigames you enter from the city**: WWE fighting (vs AI, local 2P, or online), 3D Connect 4, and 3D Tic-Tac-Toe. Other stations in the city are placeholders.

It runs entirely in the browser. There is no game server. The only backend is small Next.js API routes for the leaderboard (Prisma).

## 2. Are we using a game engine?

**No.** We use libraries and wrote the engine layer ourselves.

| Concern | What we use | Notes |
|---|---|---|
| Rendering | **three.js** (WebGL2) | A renderer and scene graph, not a full engine. It has no game loop, physics, input or asset pipeline of its own. |
| Physics | **Rapier 3D** (`@dimforge/rapier3d-compat`) | Rust compiled to WASM. Rigid bodies, colliders and continuous collision detection (CCD). |
| UI shell | **Next.js 15 / React 19** | Menus, HUD, modals. Tailwind and lucide-react for styling and icons. |
| Audio | **Web Audio API** (`src/lib/soundEngine.ts`) | Every sound is synthesised in code. No audio files. |
| Online play | **PeerJS** (WebRTC) | See section 8. |
| Persistence | **Prisma** | Leaderboard only. |

We did not use Unity, Unreal, Godot, Babylon or PlayCanvas. The trade-off is that we own the loop, input, streaming and animation code. In exchange we get a small bundle and full control, with no editor or tooling.

**Our "engine" layers:**
- `src/games/GameEngine.ts` is the base class for the minigames. It sets up the renderer, lighting, camera orbit, pointer input, resize handling and a `requestAnimationFrame` loop. Each minigame implements `setupGame / update / reset`.
- `src/games/world/LoungeWorld.ts` is the open-world coordinator. It has its own loop, input and camera, and it owns physics, chunk streaming, traffic, NPCs and cars.

## 3. Repository map

```
src/app/                    Next.js shell (page.tsx switches world <-> minigame)
src/components/             React overlays: HUD, minimap, map modal, WWE UI, mobile controls
src/games/GameEngine.ts     Base class for minigames
src/games/world/            Open world
  LoungeWorld.ts            Master loop, input, stations, cars, camera
  ChunkManager.ts           2D grid streaming
  CityGenerator.ts          Buildings + their colliders
  RoadGenerator.ts          Roads, intersections, signals
  EnvironmentSpawner.ts     Trees, lamps, props, bridge, highway verge
  AssetLoader.ts            GLB/OBJ loading and cache
  VoxelAvatar.ts            Skeletal block-character + animation clips
  VoxelVehicle.ts           Car visuals (procedural body or GLB)
  physics/                  PhysicsWorld, CollisionSystem, VehiclePhysics, PlayerPhysics, CarSpecs
  traffic/                  AI traffic
src/games/wwe/              WWE fighting engine
src/games/connect4, tictactoe3d/
src/lib/                    soundEngine, netplay (WebRTC), types, db
```

## 4. How the main loop works

`LoungeWorld.animate()` runs every frame:

1. `delta = min(clock.getDelta(), 0.05)`. Clamped so a background tab can't cause a giant step.
2. `PhysicsWorld.step(delta)` advances Rapier.
3. `chunkManager.processChunkQueue()` builds at most 1-2 chunks (time-sliced).
4. Day/night update, then clouds.
5. `updateDriving()` or `updateWalking()`. These read input, set velocities and move the camera.
6. Traffic and NPC update, then proximity checks (stations, nearest car).
7. `renderer.render()`.

Physics runs **before** gameplay code reads state. That means the car code always sees post-collision velocities.

## 5. Loading heavy assets and avoiding lag

### Asset loading (`AssetLoader.ts`)
- **Preload in parallel.** `preloadAll()` loads every GLB (buildings, trees, lamps, cars, characters) with `Promise.allSettled`. One failed file doesn't block the rest.
- **Load once, clone many.** Each model is parsed once and kept in a cache keyed by name. `cloneModel()` uses `Object3D.clone(true)`, which shares geometry and materials with the original. A hundred buildings cost one set of geometry in memory.
- **Non-blocking start.** The world renders immediately with procedural fallbacks (a box building, a procedural car). When GLBs finish, `refreshChunksWithAssets()` swaps in the real models. The player never waits on a loading screen.
- **Normalised on mount.** Car GLBs are scaled to a target length and sit on the ground using their bounding box, so any model works without hand-tuned offsets.

### Streaming (`ChunkManager.ts`)
- The world is a grid of **80 m chunks**. Only a **5x5 area** around the player exists (`activeRadius = 2`), plus a forward lookahead when you're moving fast.
- Chunks are generated **deterministically from a seed** (`hash(cx, cz)`), so the same place always looks the same. Nothing is stored.
- **Time-slicing:** chunks go into a queue and the loop builds 1-2 per frame, so crossing a boundary never causes one big hitch.
- The central downtown block is never despawned.
- When a chunk despawns, its Rapier bodies are removed with it (`unregisterChunkColliders`).

### Rendering cost controls
- Pixel ratio capped at 1.5 in the world (2.0 in minigames).
- **Only the sun casts shadows**, plus the main car and building meshes. Props receive shadows only. No per-light shadow maps.
- Neon trims and signs use `MeshBasicMaterial` (no lighting cost).
- Far clip plane of 700 m with a bounded active area, so draw calls stay bounded.
- Signs use canvas textures. The audio uses no files.

### Physics cost controls
- Static scenery uses **simple boxes and cylinders**, never triangle-mesh colliders.
- Colliders are created and destroyed with their chunk, so only nearby ones exist.
- Parked cars are static boxes. There is exactly one dynamic car body, and it's disabled (`setEnabled(false)`) when nobody is driving.
- Physics delta is clamped to 0.05 s.

### Honest limitations
- Buildings are individual meshes, not `InstancedMesh`, so draw calls grow with building count. Instancing would be the next big win.
- Some per-building geometry (rooftop trims) is created per chunk and not explicitly `dispose()`d on despawn. Long sessions may slowly leak GPU memory. This is worth fixing.
- Several `PointLight`s exist (station interiors, avatar aura). More of them would cost more.

## 6. Physics

**Package:** `@dimforge/rapier3d-compat` (WASM, initialised once in `PhysicsWorld`, a singleton).

**World:** gravity -9.81. One huge static ground box (40 km wide) at y=0.

### Player (`PlayerPhysics.ts`)
A dynamic **capsule** with rotations locked. We set horizontal velocity each frame from input and keep Rapier's vertical velocity (gravity and jumping). Grounding is judged from vertical speed and height.

### Cars (`VehiclePhysics.ts`)
We do **not** use Rapier's vehicle controller. We use one dynamic box body (yaw is the only free rotation) and write our own driving model, then let Rapier handle collisions.

- **Longitudinal:** engine acceleration is `peakAccel * (1 - (v/vTop)^2.2)`, with a gear sawtooth, a short torque cut on each gear shift, and a throttle pedal that ramps in. Coasting applies rolling resistance, engine braking and aero drag. Braking is a capped deceleration.
- **Steering:** a bicycle model, `yawRate = v * tan(steer) / wheelbase`. Steering angle shrinks with speed, and yaw rate is capped by tyre grip.
- **Lateral grip:** we keep the world velocity while the car turns and remove sideways speed with a **capped** friction force. Slip angles, understeer and drifts come from that without scripting.
- **Handbrake drift:** lower grip and a boosted yaw rate, plus a counter-steer assist that stops the car spinning. Drift angle and score feed the HUD.
- **Collisions:** CCD is on so 200 km/h can't tunnel through 0.35 m walls. Friction is set to 0 with the Min combine rule, because tyre friction is modelled by us. Otherwise Rapier's contact friction silently removed about 4 m/s^2 and made walls grab the car.
- **Crash feedback:** each frame we compare the speed we commanded with the speed Rapier returns. A big drop triggers the thud sound.
- **Per-car handling:** `CarSpecs.ts` defines top speed, acceleration, brakes, grip, drift grip, steering, wheelbase, mass, gears and collider size. Entering a car calls `applySpec()`.

Verified headlessly: 0-100 km/h is 3.9 s for the Roadster, 2.95 s for the Volt GT, 6.1 s for the Titan SUV, and 3.5 s for the Interceptor. At full speed each car stops at the wall face.

### Buildings
`CityGenerator` computes each GLB's real bounding box after scaling and builds the collider from it (size and centre offset), rotated like the mesh. Colliders were previously a fixed 14 m. Also, chunks built before Rapier finished loading had none, so after physics is ready we rebuild all active chunks.

## 7. Characters and animation (`VoxelAvatar.ts`)

The avatar is a block skeleton:

```
group (placed/rotated by the game)
 └ body            pivot at the feet: fall over, crouch, lunge
    ├ legs         hip + knee
    └ upperPivot   pivot at the hips: lean/twist
        └ torso, head, arms (shoulder + elbow)
```

- A **pose** is a set of joint angles. A **clip** is a list of keyframes (partial poses). The sampler blends keyframes with smoothstep and the avatar eases toward the result.
- Combat clips: jab, cross, kick, power slam (attacker and victim), hit, heavy hit, guard hit, knockout, get up, victory.
- Each clip declares an `impact` time. The game schedules damage for that moment, so hits connect when the fist or foot does.
- World walking uses the same joints (knees and elbows bend).

## 8. WWE game and online play

### Rules (`WWEFighter3D.ts`)
- Fighters: health, energy, guard, stun, knockback and an attack sequence number (used to cancel stale scheduled hits).
- Attacks: punch (a second tap within 1 s becomes a cross), kick, and a finisher that needs a full energy bar and close range.
- Hit stop and camera shake on impact, spark particles, and a camera that follows the midpoint.
- Movement is camera-relative and applied in world space. The animation derives forward and strafe speed from the opponent's direction.
- **AI:** three difficulty profiles (reaction time, aggression, block chance, speed). It keeps range, circles, blocks incoming attacks probabilistically, and chains combos.

### Online (`src/lib/netplay.ts`)
- **Transport:** WebRTC data channel through PeerJS. Players share a 5-character room code or `/?join=CODE`.
- **Authority:** the **host** runs the whole simulation. The **guest** sends only its inputs and attack commands (`in`, `atk`, `rematch`).
- The host sends 20 Hz snapshots (positions, health, energy, guard, phase, countdown), plus events: `clip` (play animation), `fx` (hit effects and sound), `reset`, `over`.
- The guest interpolates positions and plays clips and effects from the events. It never calculates damage.
- **Why this suits Vercel:** the game data never touches a server, so no WebSocket server is needed. Vercel only serves static files over HTTPS (required for WebRTC). PeerJS's public broker is used only for the initial handshake.
- **Limits:** some strict corporate or mobile NATs need a TURN relay, which isn't configured. PeerJS's free broker has no uptime guarantee. The host has no latency, and the guest feels the round trip.

## 9. Audio (`soundEngine.ts`)
All effects (punches, kicks, engine, tyre screech, ring bell, UI) are generated by oscillators and noise through the Web Audio API. The engine sound follows throttle and speed. Zero audio assets.

## 10. Safety nets that keep it from breaking
- Frame deltas clamped to 0.05 in every loop.
- NaN guards on every vehicle velocity and position write.
- `Promise.allSettled` for asset loading, plus procedural fallbacks.
- Chunk colliders are removed on despawn.
- Match phases (lobby, countdown, fight, over) gate all combat actions.

## 11. Testing
- `npm run build` runs the type check and production build.
- `npm test` runs `tests/vehicle-physics.test.mjs`. It tests a **copy** of the old acceleration formulas and does not exercise the real physics. It should be rewritten.
- The new car physics was checked with a headless Rapier script (acceleration, top speed, wall hits, cornering, drift).
- Not yet covered by automated tests: WWE rules, online sync and visuals. These need manual play, including two browsers for online.

## 12. Suggested next steps
1. Use `InstancedMesh` for repeated buildings and props.
2. Dispose geometry and materials when chunks despawn.
3. Add a TURN server for online play across restrictive networks.
4. Replace the stale vehicle test with one that imports the real physics.
5. Add a cheap LOD for distant buildings, and merge static geometry per chunk.
