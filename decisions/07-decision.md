# Decision 07: Dynamic Day/Night Cycle, High-Fidelity Voxel Avatar & Living City World

- **Date:** 2026-11-27
- **Status:** Accepted & In Implementation
- **Author:** Raghav Singla & Antigravity

---

## 1. Context & Architectural Upgrades

Based on user direction, the world and UI must feel complete, atmospheric, and alive:
1. **Dynamic Day / Night Cycle**:
   - Real-time celestial orbit of the **Sun** and **Moon**.
   - Atmospheric sky gradient shifts:
     - **Morning/Noon:** Vibrant cyan-blue sky, bright directional sunlight (`#fff8e7`), soft terrain shadows, daytime building window tones.
     - **Golden Sunset:** Rich amber and magenta horizon, dramatic long shadows.
     - **Cyberpunk Night:** Deep indigo sky (`#050814`), glowing moon with procedural craters, twinkling celestial starfield, and streetlamps and neon signs turn on with vibrant emissive glows.
   - Interactive Day/Night HUD toggle for instant switching or continuous automatic rotation.
2. **High-Fidelity Minecraft Voxel Avatar**:
   - Layered head mesh with 3D hair bangs and cyber headphones.
   - Distinctive facial features: animated blinking eyes and expression.
   - Detailed clothing: hoodie with drawstrings, jeans, and sneakers.
   - Realistic inverse kinematics & smooth limb swinging with forward sprint tilt.
   - In-cockpit driving pose with hands grasping the steering wheel.
3. **Complete City Environment & Skyline**:
   - Road network with cross intersections, pedestrian crossings, sidewalks, curbs, fire hydrants, and traffic signals.
   - Voxel foliage: lush green and cherry blossom trees, hedges, and park benches.
   - Surrounding city skyline with diverse skyscraper heights, rooftop water towers, and illuminated billboards.
4. **Enhanced UI / HUD**:
   - Corner **Circular Mini-Map / Radar** displaying player position, roads, and game building pins.
   - Digital **Vehicle Speedometer** (KM/H, RPM arc, gear shift indicator).
   - Time of Day indicator with Sun/Moon toggle button.
