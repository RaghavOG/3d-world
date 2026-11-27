import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class AssetLoader {
  private static instance: AssetLoader;
  private loader: GLTFLoader;
  private cache: Map<string, THREE.Group> = new Map();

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
      return this.cache.get(key)!.clone(true);
    }

    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          const model = gltf.scene;

          // Configure shadows and PBR materials
          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;

              if (mesh.material) {
                // Ensure PBR textures & materials are vibrant and calibrated
                const mat = mesh.material as THREE.MeshStandardMaterial;
                mat.roughness = Math.max(0.2, mat.roughness ?? 0.5);
                mat.metalness = Math.min(0.8, mat.metalness ?? 0.2);
              }
            }
          });

          this.cache.set(key, model);
          resolve(model.clone(true));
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
   * Clones a cached model synchronously
   */
  public cloneModel(key: string): THREE.Group | null {
    if (this.cache.has(key)) {
      return this.cache.get(key)!.clone(true);
    }
    return null;
  }
}
