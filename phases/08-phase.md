# Phase 08: Atmospheric World Polish, Tree Navigation & Car Driving Overhaul

- **Status:** In Progress
- **Key Milestones:**
  - [x] Tree Clearance: Elevated leaf canopies (`y >= 2.5m`) & generous spacing so avatar passes between trees smoothly
  - [x] Car Driving Overhaul: Guaranteed entry with 1-click HUD toggle, real spotlight beams, and responsive driving physics
  - [x] Time Calibration: Day/night speed slowed down 16x for peaceful, cinematic atmospheric transitions
  - [x] Atmospheric Skybox: Floating voxel clouds drifting across the sky
  - [x] Urban Street Props: Park benches, fire hydrants, traffic signals, and multi-tier voxel skyscrapers
  - [x] Clean Git Commit Tracking

---

## 1. Tree Clearance Dimensions

- **Trunk Base:** `0.5 x 2.6 x 0.5`
- **Canopy Base Height:** Starts at `y = 2.5` (Avatar eye height is `1.48`, total height `1.85`)
- **Horizontal Clearance:** `16.0` to `22.0` units between tree clusters
- **Result:** Avatar can freely navigate, run, and weave through forested sidewalks without snagging.
