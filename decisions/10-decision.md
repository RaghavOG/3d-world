# Decision 10: Complete Kenney GLB Instantiation, Colormap Palette Ingestion & Seamless Fog Horizon

## Context & Problem
The user observed:
1. The 3D world was still displaying primitive box buildings and trees rather than the downloaded Kenney GLB assets.
2. The world was not truly endless; buildings and road structures prematurely vanished/popped as the player moved forward.

Root cause analysis identified:
- Kenney `.glb` files require an external palette texture (`Textures/colormap.png`). Without it, GLTFLoader failed to texture models and fell back to procedural boxes.
- `VoxelVehicle` did not isolate procedural body meshes when mounting the GLB car, resulting in overlapping voxel parts.
- `ChunkManager` view distance was capped at 150m ahead and 100m behind with inadequate exponential fog, exposing visible despawning.
- The world lacked cross-streets and lateral terrain, creating empty void boundaries.

## Decisions Made
1. **Download & Package Authentic Kenney Textures:**
   - Pulled official Kenney colormap PNGs and character textures into `public/assets/{buildings,roads,vehicles,characters}/Textures/`.
2. **Parallel GLB Preloader in `AssetLoader.ts`:**
   - Preload all 5 building variants, 3 tree variants, curved street lamps, and 4 vehicle types on application startup with deep cloning.
3. **840m Active Chunk Streamer with Cross-Streets in `ChunkManager.ts`:**
   - Extended chunk bounds to 8 ahead (~480m) and 6 behind (~360m).
   - Added 4-lane asphalt grand avenue, cross-street intersections every 120m, pedestrian crossings, 170m lateral ground plates, parked cars, illuminated lamps, and real Kenney buildings.
4. **Clean Mounting in `VoxelVehicle.ts`:**
   - Grouped procedural parts into `proceduralBody` and hid procedural wheels on GLB mounting.
5. **Linear Atmospheric Horizon Fog:**
   - Implemented `THREE.Fog(color, 260, 480)` and camera far distance of 700 to guarantee zero visible pop-in.
