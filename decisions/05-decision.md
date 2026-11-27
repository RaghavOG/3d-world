# Decision 05: Minecraft-Style Voxel Avatar, 3D City Hub & 3D WWE Fighter Game

- **Date:** 2026-11-27
- **Status:** Accepted & In Implementation
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Feature Expansion

The user requested two major innovations:
1. **Minecraft-Style 3D Voxel Avatar & City Hub**:
   - A visible 3D character avatar with head, torso, articulated arms, and legs.
   - Procedural animations: Idle sway, walking, sprinting, jumping, and punching.
   - An expanded 3D City environment with streets, crosswalks, skyscraper facades with neon billboards, streetlamps, and trees.
2. **3D WWE / Wrestling Fighter Game**:
   - An interactive 3D wrestling ring arena (elevated canvas mat, 4 ring posts, 3 elastic ropes, turnbuckle pads).
   - Real-time combat system:
     - Health bars & Special Energy Meters.
     - Controls: Jab/Punch (`J`), Heavy Kick (`K`), Block/Guard (`L`), and WWE Finisher Slam (`Space`).
     - Hit reactions, physical knockback, hit spark particles, KO detection, and procedural crowd cheering / ring bell sounds via Web Audio API.
     - Playable Solo vs AI Opponent or 2-Player Local Duel.

---

## 2. Technical Implementation Architecture

### A. Procedural Voxel Avatar (`VoxelAvatar.ts`)
- Built entirely out of procedural `THREE.BoxGeometry` with zero external mesh downloads:
  - Head (`0.5 x 0.5 x 0.5`) with expressive face texture.
  - Torso (`0.5 x 0.75 x 0.25`).
  - Left & Right Arms (`0.25 x 0.75 x 0.25`) with pivot points at shoulders.
  - Left & Right Legs (`0.25 x 0.75 x 0.25`) with pivot points at hips.
- Animation State Machine:
  - `state: 'idle' | 'walk' | 'run' | 'jump' | 'punch'`
  - Sinusoidal oscillation drives limb swing rotations (`Math.sin(time * speed)`).
  - Jump trajectory computes vertical velocity and ground collision.

### B. 3D City Environment (`CityWorld.ts`)
- Voxel city blocks with asphalt roads, glowing zebra crossings, and procedural skyscrapers (`BoxGeometry` clusters with window tile matrices).
- Interactive game zones placed along the city avenue, including the **Grand WWE Wrestling Arena**.

### C. 3D WWE Combat Engine (`WWEFighter3D.ts`)
- 3D Ring with bounding collision ropes.
- State machines for both fighters: `IDLE`, `WALKING`, `PUNCHING`, `KICKING`, `BLOCKING`, `HIT_STUN`, `KNOCKED_OUT`.
- AI Bot: Evaluates distance, chooses between approach, jabs, blocks, and counter-attacks.
