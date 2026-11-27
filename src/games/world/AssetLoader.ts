import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const ASSET_KEYS = {
  // Buildings
  BUILDING_A: 'building-a',
  BUILDING_B: 'building-b',
  BUILDING_C: 'building-c',
  BUILDING_D: 'building-d',
  BUILDING_E: 'building-e',
  // Nature
  TREE_BLOCKS: 'tree-blocks',
  TREE_DEFAULT: 'tree-default',
  TREE_BLOCKS_FALL: 'tree-blocks-fall',
  // Roads / Props
  LIGHT_CURVED: 'light-curved',
  LIGHT_DOUBLE: 'light-double',
  // Vehicles
  SEDAN_SPORTS: 'sedan-sports',
  SUV_LUXURY: 'suv-luxury',
  POLICE: 'police',
  RACE_FUTURE: 'race-future',
  // Characters
  CHARACTER_A: 'character-a',
  CHARACTER_B: 'character-b',
} as const;

export class AssetLoader {
  private static instance: AssetLoader;
  private loader: GLTFLoader;
  private cache: Map<string, THREE.Group> = new Map();
  private isPreloaded = false;
  private preloadPromise: Promise<void> | null = null;

  private constructor() {
    this.loader = new GLTFLoader();
  }

  public static getInstance(): AssetLoader {
    if (!AssetLoader.instance) {
      AssetLoader.instance = new AssetLoader();
    }
    return AssetLoader.instance;
  }

  /**
   * Load a GLB model with in-memory caching and PBR shadow setup
   */
  public async loadGLB(url: string, key: string): Promise<THREE.Group> {
    if (this.cache.has(key)) {
      return this.cloneModel(key)!;
    }

    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const model = gltf.scene;

          const isShadowCaster =
            key.startsWith('building') ||
            key.startsWith('sedan') ||
            key.startsWith('suv') ||
            key.startsWith('police') ||
            key.startsWith('race');

          // Configure shadows and PBR materials
          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = isShadowCaster;
              mesh.receiveShadow = true;

              if (mesh.material) {
                const mat = mesh.material as THREE.MeshStandardMaterial;
                mat.roughness = Math.max(0.3, mat.roughness ?? 0.5);
                mat.metalness = Math.min(0.7, mat.metalness ?? 0.2);
              }
            }
          });

          this.cache.set(key, model);
          resolve(this.cloneModel(key)!);
        },
        undefined,
        (error) => {
          console.warn(`Failed to load GLB from ${url}:`, error);
          reject(error);
        }
      );
    });
  }

  /**
   * Preload all Kenney 3D assets in parallel so chunk streaming never stalls
   */
  public async preloadAll(): Promise<void> {
    if (this.isPreloaded) return;
    if (this.preloadPromise) return this.preloadPromise;

    const assetsToLoad: { url: string; key: string }[] = [
      { url: '/assets/buildings/building-a.glb', key: ASSET_KEYS.BUILDING_A },
      { url: '/assets/buildings/building-b.glb', key: ASSET_KEYS.BUILDING_B },
      { url: '/assets/buildings/building-c.glb', key: ASSET_KEYS.BUILDING_C },
      { url: '/assets/buildings/building-d.glb', key: ASSET_KEYS.BUILDING_D },
      { url: '/assets/buildings/building-e.glb', key: ASSET_KEYS.BUILDING_E },
      { url: '/assets/nature/tree_blocks.glb', key: ASSET_KEYS.TREE_BLOCKS },
      { url: '/assets/nature/tree_default.glb', key: ASSET_KEYS.TREE_DEFAULT },
      { url: '/assets/nature/tree_blocks_fall.glb', key: ASSET_KEYS.TREE_BLOCKS_FALL },
      { url: '/assets/roads/light-curved.glb', key: ASSET_KEYS.LIGHT_CURVED },
      { url: '/assets/roads/light-square-double.glb', key: ASSET_KEYS.LIGHT_DOUBLE },
      { url: '/assets/vehicles/sedan-sports.glb', key: ASSET_KEYS.SEDAN_SPORTS },
      { url: '/assets/vehicles/suv-luxury.glb', key: ASSET_KEYS.SUV_LUXURY },
      { url: '/assets/vehicles/police.glb', key: ASSET_KEYS.POLICE },
      { url: '/assets/vehicles/race-future.glb', key: ASSET_KEYS.RACE_FUTURE },
      { url: '/assets/characters/character-a.glb', key: ASSET_KEYS.CHARACTER_A },
      { url: '/assets/characters/character-b.glb', key: ASSET_KEYS.CHARACTER_B },
    ];

    this.preloadPromise = (async () => {
      const results = await Promise.allSettled(
        assetsToLoad.map((item) => this.loadGLB(item.url, item.key))
      );
      const loadedCount = results.filter((r) => r.status === 'fulfilled').length;
      console.log(`[AssetLoader] Preloaded ${loadedCount}/${assetsToLoad.length} Kenney GLB models.`);
      this.isPreloaded = true;
    })();

    return this.preloadPromise;
  }

  public hasModel(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Clones a cached model synchronously with all mesh shadows enabled
   */
  public cloneModel(key: string): THREE.Group | null {
    const original = this.cache.get(key);
    if (!original) return null;

    const clone = original.clone(true);
    const isShadowCaster =
      key.startsWith('building') ||
      key.startsWith('sedan') ||
      key.startsWith('suv') ||
      key.startsWith('police') ||
      key.startsWith('race');

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = isShadowCaster;
        mesh.receiveShadow = true;
      }
    });
    return clone;
  }

  public getRandomBuilding(seed: number): THREE.Group | null {
    const buildingKeys = [
      ASSET_KEYS.BUILDING_A,
      ASSET_KEYS.BUILDING_B,
      ASSET_KEYS.BUILDING_C,
      ASSET_KEYS.BUILDING_D,
      ASSET_KEYS.BUILDING_E,
    ];
    const key = buildingKeys[Math.abs(seed) % buildingKeys.length];
    return this.cloneModel(key);
  }

  public getRandomTree(seed: number): THREE.Group | null {
    const treeKeys = [
      ASSET_KEYS.TREE_BLOCKS,
      ASSET_KEYS.TREE_DEFAULT,
      ASSET_KEYS.TREE_BLOCKS_FALL,
    ];
    const key = treeKeys[Math.abs(seed) % treeKeys.length];
    return this.cloneModel(key);
  }

  public getRandomVehicle(seed: number): THREE.Group | null {
    const vehicleKeys = [
      ASSET_KEYS.SEDAN_SPORTS,
      ASSET_KEYS.SUV_LUXURY,
      ASSET_KEYS.POLICE,
      ASSET_KEYS.RACE_FUTURE,
    ];
    const key = vehicleKeys[Math.abs(seed) % vehicleKeys.length];
    return this.cloneModel(key);
  }
}
