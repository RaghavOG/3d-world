# Phase 06: Endless Voxel City, Driveable Cars & Themed Game Buildings

- **Status:** In Progress
- **Milestones:**
  - [x] Voxel Sports Car Model & Physics Controller (`VoxelVehicle.ts`)
  - [x] Walk / Drive Mode Toggle (`F` key & Mobile `[ ENTER CAR ]` button)
  - [x] Paved Roads with Yellow Stripes, Sidewalks, Streetlamps & Voxel Trees
  - [x] Moving NPC Traffic Vehicles cruising along city avenues
  - [x] Themed Game Buildings (WWE WrestleColosseum, Cyber Arcade, Bowling Hall)
  - [x] Procedural Engine Sound Synthesizer in `soundEngine.ts`
  - [x] Git Commit Checkpoints

---

## 1. Car Driving Dynamics

- **Controls:**
  - `W` / Arrow Up: Accelerate
  - `S` / Arrow Down: Reverse / Brake
  - `A` / Arrow Left: Steer Left
  - `D` / Arrow Right: Steer Right
  - `Space`: Handbrake / Drift
  - `F`: Toggle between Walking as Avatar vs Driving Car
- **Physics Solver:**
  - Forward velocity with drag resistance.
  - Angular steering velocity with automatic recentering.
  - Camera follows behind vehicle at higher velocity offset for cinematic speed sensation.
