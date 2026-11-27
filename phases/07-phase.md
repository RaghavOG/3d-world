# Phase 07: Dynamic Day/Night Cycle, Enhanced Avatar & Living Voxel City

- **Status:** In Progress
- **Key Deliverables:**
  - [x] Dynamic Celestial Day/Night Cycle with Sun/Moon lighting transitions
  - [x] Starfield & Floating Voxel Clouds
  - [x] High-Fidelity Minecraft Voxel Avatar (headphones, layered hair, sneaker details)
  - [x] Complete Urban Street Grid (intersections, crosswalks, trees, benches, hydrants)
  - [x] Modern Minimap / Radar HUD with game building pins
  - [x] Sports Car Digital Speedometer HUD
  - [x] Clean Git Commit Tracking

---

## 1. Day / Night Engine Specification

```
Time (0.0 to 1.0)
0.00 - 0.20 : Sunrise / Dawn (Soft pink & amber ambient)
0.20 - 0.70 : Bright Daylight (High-angle golden sun, blue sky, soft shadows)
0.70 - 0.85 : Sunset / Twilight (Deep crimson & purple sky, long shadows)
0.85 - 1.00 : Cyber Night (Indigo sky, moon glow, neon lights & streetlamps on)
```

Lighting updates modulate:
- `scene.background` & `scene.fog`
- `sunLight.color`, `sunLight.intensity`, and directional position
- `ambientLight.intensity` and color temperature
- City window emissive intensities
