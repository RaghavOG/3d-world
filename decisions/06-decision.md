# Decision 06: Endless Voxel City, Driveable Cars & Themed Game Buildings

- **Date:** 2026-11-27
- **Status:** Accepted & In Implementation
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Architecture Evolution

The user requested an open-world sandbox expansion:
1. **Proper City Roads & Infrastructure**: Asphalt multi-lane boulevards, dashed center stripes, pedestrian sidewalks, traffic lights, and voxel trees.
2. **Driveable Cars (Endless Driving Mechanics)**:
   - Walk/Drive Toggle: Player can roam on foot as their Minecraft avatar or enter a voxel car (`F` key or Tap `[ ENTER CAR ]`).
   - Car Physics: Acceleration, braking, reverse, tire friction/steering, and procedural engine audio.
   - Ambient NPC traffic cruising on road lanes.
3. **Endless World Chunk Streamer**:
   - Procedural road and city block generation that streams ahead of the vehicle for endless cruising.
4. **Architectural Game Buildings**:
   - Themed buildings replace simple tables:
     - **The WWE WrestleColosseum** (Stadium arena with spotlights).
     - **Cyber Arcade Parlor** (3D Tic-Tac-Toe neon arcade).
     - **Billiards & Bowling Hall** (Bar lounge with outdoor giant pins).
     - **Chess Grand Pavilion** (Glass-domed monument).

---

## 2. Zero-Lag Performance Guarantees

- **Chunk Pooling:** Recycles road and building chunks when they fall behind the player camera.
- **Instanced Trees & Streetlights:** All street foliage and light poles rendered in single batched draw calls (`THREE.InstancedMesh`).
- **Web Audio Engine Synthesizer:** Real-time car engine revs, gear shifts, and tire squeals synthesized via pitch-modulated sawtooth oscillators.
