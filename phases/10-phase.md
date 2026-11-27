# Phase 10: Complete Kenney GLB City Instantiation, Seamless Endless World & Popping Elimination

- **Status:** Completed
- **Architecture Philosophy:**
  *"True endless worlds require infinite procedural generation with dynamic asset caching, seamless fog horizon masking, and zero pop-in."*

---

## 1. Key Problem Diagnoses

1. **Procedural Box Fallback Overload:**
   - `ChunkManager` previously constructed buildings from primitive `BoxGeometry` and trees from procedural boxes because the Kenney GLBs were missing their required `colormap.png` texture palette (triggering 404s).
   - In `VoxelVehicle`, mounting the GLB car failed to hide procedural hoods, windshields, spoilers, and wheels, resulting in severe visual clipping.
2. **Chunk Despawning Popping & Tiny Visible Bounds:**
   - Chunks were restricted to `visibleChunksAhead = 3` (150m) and `visibleChunksBehind = 2` (100m).
   - Exponential fog (`FogExp2` 0.005) only had ~50% density at 150m, causing buildings and roads to blatantly vanish right before the player's eyes.
   - The city had no cross-streets or lateral ground plates, meaning driving sideways resulted in an empty void.

---

## 2. Phase 10 Solutions Implemented

1. **Kenney Texture Palette Integration:**
   - Downloaded and placed authentic Kenney `colormap.png` textures into:
     - `public/assets/buildings/Textures/colormap.png`
     - `public/assets/roads/Textures/colormap.png`
     - `public/assets/vehicles/Textures/colormap.png`
     - `public/assets/characters/Textures/texture-a.png` and `texture-b.png`
2. **Parallel GLB Preloader in `AssetLoader.ts`:**
   - Preloads all buildings (`building-a` through `building-e`), trees (`tree_blocks`, `tree_default`, `tree_blocks_fall`), lamps (`light-curved`), vehicles (`sedan-sports`, `suv-luxury`, `police`, `race-future`), and characters.
   - Deep clones models synchronously for 60 FPS chunk generation.
3. **Endless City Boulevard with Cross Streets in `ChunkManager.ts`:**
   - Expanded active streaming span to **14 chunks (840m total)**: 8 chunks ahead (~480m) and 6 chunks behind (~360m).
   - Added 170m wide lateral city ground foundation and grand 4-lane avenue with lane markings and parking bays.
   - Added cross-street intersections every 2 chunks with pedestrian zebra crossings.
   - Instantiated real Kenney GLB commercial buildings (scaled 15-22m tall), Kenney trees, illuminated curved street lamps, and parked ambient cars.
4. **Procedural Body Isolation in `VoxelVehicle.ts`:**
   - Grouped procedural meshes into `proceduralBody` and hid procedural wheels on `setCustomModel()`, ensuring pristine, unclipped Kenney sports car driving.
5. **Atmospheric Horizon Fog & Solar Tracking in `LoungeWorld.ts`:**
   - Upgraded fog to linear `THREE.Fog(color, 260, 480)`. Objects beyond 480m are 100% masked by the sky horizon and emerge smoothly without popping.
   - Camera far plane expanded from 450 to 700.
   - Directional sun, moon, and shadow volume track player Z position continuously.
