# Phase 16: Car Garage & Physics Rewrite, Solid World, WWE Combat Overhaul & Online Play

## 🎯 Phase Objective
Turn the prototype into a proper game: drivable cars that handle and accelerate believably, a world you can no longer walk through, "enter car only when next to one", proper fight animations in the WWE arena, and two-player online matches via a shared room code or link.

---

## 🛠️ Implementation Summary

### 1. Car garage & handling
- **`physics/CarSpecs.ts` (new):** four cars (Apex Roadster, Volt GT, Titan SUV, Interceptor), each with its own top speed, acceleration, brakes, grip, drift grip, steering, wheelbase, mass, gears and collider size.
- **`physics/VehiclePhysics.ts` (rewritten):** gear-based torque curve with shift cut and throttle ramp; bicycle-model steering; world velocity preserved while yawing with capped lateral tyre friction (natural understeer, slip angles, drifts); counter-steer assist; CCD on; contact friction set to 0 so the ground and walls no longer steal speed; crash detection for impact sound.
- **`VoxelVehicle.ts`:** GLB cars are normalised to a target length and grounded from their bounding box.
- **`LoungeWorld.ts`:** four cars parked at the spawn; one dynamic body is enabled only while driving; parked cars get static colliders.

### 2. "F only near a car"
- `toggleDriveMode()` now requires a car within 5.5 m and boards the nearest one. HUD prompt shows the car name; the Drive button is disabled when none is in reach.

### 3. Solid world
- **Buildings:** colliders are built from each GLB's real bounding box (previously a fixed 14 m).
- **Race condition:** chunks generated before Rapier finished loading had no colliders; chunks are rebuilt once physics is ready.
- **Phantom walls:** removed stale hard-coded colliders at old coordinates; added real footprints for game stations; ground collider enlarged for the endless highway.

### 4. WWE combat
- **`VoxelAvatar.ts` (rewritten):** jointed skeleton (knees, elbows, hip pivot) with keyframed clips: jab, cross, roundhouse kick, power slam (attacker + victim), hit, heavy hit, guard hit, knockout, get up, victory. Each clip declares its impact frame.
- **`WWEFighter3D.ts` (rewritten):** damage lands on the impact frame; combo chaining; hit stop, camera shake and sparks; camera-relative movement; AI with easy/medium/hard profiles; match phases (lobby, countdown, fight, over).
- **`WWECombatCanvas.tsx`:** mode menu, difficulty picker, countdown, combo counter, touch pad, rematch.

### 5. Online play
- **`lib/netplay.ts` (new):** PeerJS room codes and invite links (`/?join=CODE`), host-authoritative: guest sends inputs, host sends 20 Hz snapshots plus clip/fx events.
- **`app/page.tsx`:** invite link opens WWE and joins automatically.

### 6. Documentation
- **`docs/ENGINEERING.md` (new):** architecture, streaming, physics, animation and netcode write-up.

---

## 🔬 Verification Gate Results
1. `npx tsc --noEmit` and `npm run build` -> Exit Code `0`.
2. Headless Rapier simulation: 0-100 km/h 3.9 s (Roadster), 2.95 s (Volt GT), 6.1 s (Titan SUV), 3.5 s (Interceptor); cars stop at the wall face from top speed with no tunnelling.
3. Not yet verified: visuals, WWE feel and two-browser online play (manual testing needed).
4. `tests/vehicle-physics.test.mjs` tests a copy of the old formulas and needs rewriting.
