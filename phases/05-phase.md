# Phase 05: Minecraft Voxel Avatar, 3D City Hub & 3D WWE Fighter Duel

- **Status:** In Progress
- **Key Milestones:**
  - [x] Voxel Avatar Specification & Procedural Limb Rigging (`VoxelAvatar.ts`)
  - [x] 3D City Hub Environment & 3rd-Person Follow Camera
  - [x] Web Audio Synthesizer: Combat SFX (Punches, Ring Bell, Impact Sparks)
  - [x] 3D WWE Wrestling Ring Arena & Two-Fighter Combat Engine (`WWEFighter3D.ts`)
  - [x] Mobile Combat HUD & Virtual Controls (Punch, Kick, Guard, Finisher)
  - [x] Frequent Git Commit Checkpoints

---

## 1. Voxel Avatar Locomotion & Animations

The user controls a Minecraft-style voxel character:
- **Head & Torso:** Articulated with expressive procedural canvas faces.
- **Limbs:** Arms and legs pivot around realistic shoulder and hip joints.
- **Locomotion States:**
  - `Idle`: Subtle breathing bounce.
  - `Walk`: Classic counter-swinging arms and legs.
  - `Sprint`: High-frequency, wider limb swings.
  - `Jump`: Legs tuck upwards, parabolic arc trajectory.
  - `Punch / Attack`: Right arm strikes straight forward.

---

## 2. Two-Fighter 3D WWE Combat Mechanics

- **Arena:** 3D wrestling ring with turnbuckles, elevated mat, and elastic ropes.
- **Combat Controls:**
  - `J` / Tap [PUNCH]: Quick Jab
  - `K` / Tap [KICK]: Heavy Kick
  - `L` / Hold [GUARD]: Defensive Block
  - `Space` / Tap [FINISHER]: WWE Power Slam
- **Modes:** Solo vs Smart Combat AI + 2-Player Local Tag/Duel.
