import * as THREE from 'three';
import { applySurface } from './SurfaceMaterials';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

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
  VERGE_MARKER: 'verge-marker',
  // Vehicles
  SEDAN_SPORTS: 'sedan-sports',
  ROADSTER: 'roadster',
  ROADSTER_WHEEL: 'roadster-wheel',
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
  private objLoader: OBJLoader;
  private textureLoader: THREE.TextureLoader;
  private cache: Map<string, THREE.Group> = new Map();
  private isPreloaded = false;
  private preloadPromise: Promise<void> | null = null;

  private constructor() {
    this.loader = new GLTFLoader();
    this.objLoader = new OBJLoader();
    this.textureLoader = new THREE.TextureLoader();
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
                // Concrete grain, ground grime and rain streaks on building facades.
                // Materials are shared by every clone, so this patches each once.
                if (key.startsWith('building') && mat.isMeshStandardMaterial && !mat.userData.surface) {
                  mat.userData.surface = true;
                  applySurface(mat, 'wall', 1 / 3);
                }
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

  /**
   * Loads high-fidelity aerodynamic Roadster car body, wheels, and UV texture map
   */
  public async loadRoadsterModel(): Promise<THREE.Group> {
    if (this.cache.has(ASSET_KEYS.ROADSTER)) {
      return this.cloneModel(ASSET_KEYS.ROADSTER)!;
    }

    try {
      // 1. Load Roadster texture map
      const texture = await new Promise<THREE.Texture>((resolve, reject) => {
        this.textureLoader.load(
          '/assets/vehicles/roadster_map.jpg',
          (tex) => {
            tex.flipY = false;
            tex.colorSpace = THREE.SRGBColorSpace;
            resolve(tex);
          },
          undefined,
          reject
        );
      });

      // 2. Load Roadster chassis OBJ
      const bodyObj = await new Promise<THREE.Group>((resolve, reject) => {
        this.objLoader.load('/assets/vehicles/roadster.obj', resolve, undefined, reject);
      });

      const mapMat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.28,
        metalness: 0.82,
      });

      const headlightMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffee,
        emissiveIntensity: 2.5,
        roughness: 0.1,
      });

      const rearlightMat = new THREE.MeshStandardMaterial({
        color: 0x881111,
        emissive: 0xef4444,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });

      const redlightMat = new THREE.MeshStandardMaterial({
        color: 0x661111,
        emissive: 0xdc2626,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      });

      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x050505,
        transparent: true,
        opacity: 0.65,
      });

      bodyObj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const name = mesh.name.toLowerCase();
          if (name.includes('map') || name.includes('body')) {
            mesh.material = mapMat;
          } else if (name.includes('headlight')) {
            mesh.material = headlightMat;
          } else if (name.includes('rearlight')) {
            mesh.material = rearlightMat;
          } else if (name.includes('redlight')) {
            mesh.material = redlightMat;
          } else if (name.includes('shadow')) {
            mesh.material = shadowMat;
            mesh.castShadow = false;
          }
        }
      });

      // Mathematically center the body at origin (0, 0, 0)
      const bBox = new THREE.Box3().setFromObject(bodyObj);
      const bCenter = new THREE.Vector3();
      bBox.getCenter(bCenter);

      // Center the mesh in its local coordinate frame
      bodyObj.position.set(-bCenter.x, -bBox.min.y, -bCenter.z);

      // Rotate pivot so +X (front) points +Z forward
      const roadsterRoot = new THREE.Group();
      const pivot = new THREE.Group();
      pivot.rotation.y = -Math.PI / 2;
      pivot.add(bodyObj);
      roadsterRoot.add(pivot);

      this.cache.set(ASSET_KEYS.ROADSTER, roadsterRoot);
      return this.cloneModel(ASSET_KEYS.ROADSTER)!;
    } catch (err) {
      console.warn('Roadster model load warning, falling back:', err);
      const fallback = new THREE.Group();
      return fallback;
    }
  }

  /**
   * Loads high-fidelity Roadster wheel with rubber tire and alloy rim
   */
  public async loadRoadsterWheel(): Promise<THREE.Group> {
    if (this.cache.has(ASSET_KEYS.ROADSTER_WHEEL)) {
      return this.cloneModel(ASSET_KEYS.ROADSTER_WHEEL)!;
    }

    try {
      const wheelObj = await new Promise<THREE.Group>((resolve, reject) => {
        this.objLoader.load('/assets/vehicles/roadster_wheel.obj', resolve, undefined, reject);
      });

      const tireMat = new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.88,
        metalness: 0.08,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.2,
        metalness: 0.95,
      });
      const shadowMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

      wheelObj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const name = mesh.name.toLowerCase();
          if (name.includes('tire')) {
            mesh.material = tireMat;
          } else if (name.includes('metal') || name.includes('rim')) {
            mesh.material = rimMat;
          } else if (name.includes('shadow')) {
            mesh.material = shadowMat;
          }
        }
      });

      // Mathematically center the wheel mesh at origin (0, 0, 0)
      const wBox = new THREE.Box3().setFromObject(wheelObj);
      const wCenter = new THREE.Vector3();
      wBox.getCenter(wCenter);
      wheelObj.position.set(-wCenter.x, -wCenter.y, -wCenter.z);

      const wheelRoot = new THREE.Group();
      wheelRoot.add(wheelObj);

      this.cache.set(ASSET_KEYS.ROADSTER_WHEEL, wheelRoot);
      return this.cloneModel(ASSET_KEYS.ROADSTER_WHEEL)!;
    } catch (err) {
      console.warn('Roadster wheel load warning:', err);
      return new THREE.Group();
    }
  }

  /**
   * Loads roadside guide reflector posts for the Scenic Grand Highway
   */
  public async loadVergeMarker(): Promise<THREE.Group> {
    if (this.cache.has(ASSET_KEYS.VERGE_MARKER)) {
      return this.cloneModel(ASSET_KEYS.VERGE_MARKER)!;
    }

    try {
      const markerObj = await new Promise<THREE.Group>((resolve, reject) => {
        this.objLoader.load('/assets/props/vergemarker.obj', resolve, undefined, reject);
      });

      const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
      const reflectorMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

      markerObj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          const name = mesh.name.toLowerCase();
          if (name.includes('black')) {
            mesh.material = blackMat;
          } else if (name.includes('white') || name.includes('bollard')) {
            mesh.material = whiteMat;
          } else if (name.includes('reflect')) {
            mesh.material = reflectorMat;
          }
        }
      });

      markerObj.scale.set(1.4, 1.4, 1.4);
      this.cache.set(ASSET_KEYS.VERGE_MARKER, markerObj);
      return this.cloneModel(ASSET_KEYS.VERGE_MARKER)!;
    } catch (err) {
      console.warn('Verge marker load warning:', err);
      return new THREE.Group();
    }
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
