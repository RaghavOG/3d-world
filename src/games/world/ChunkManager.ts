import * as THREE from 'three';
import { isNearRing } from './RingRoad';
import { isNearCityLandmark, isNearGameStation } from './CityLandmarks';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Collapses every plain mesh in a road group into one mesh per material.
 * A road chunk is built from hundreds of tiny planes (dashes, crosswalk bars, curbs);
 * merging turns ~200+ draw calls per chunk into a handful. Geometries are baked into
 * the group space, and the merged result is marked as owned so it is disposed on unload.
 */
function mergeStaticMeshes(root: THREE.Group) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[]; receive: boolean; cast: boolean }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // direct children only: nested groups (traffic lights) swap materials at runtime
    if (!m.isMesh || m.parent !== root || Array.isArray(m.material) || m.children.length > 0) return;
    const g = m.geometry;
    if (!g.index && !g.attributes.position) return;
    const key = m.material as THREE.Material;
    if (!buckets.has(key)) buckets.set(key, { geos: [], meshes: [], receive: false, cast: false });
    const b = buckets.get(key)!;
    const baked = (g.index ? g.toNonIndexed() : g.clone());
    baked.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    for (const name of Object.keys(baked.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') baked.deleteAttribute(name);
    }
    b.geos.push(baked);
    b.meshes.push(m);
    b.receive = b.receive || m.receiveShadow;
    b.cast = b.cast || m.castShadow;
  });
  for (const [mat, b] of buckets) {
    if (b.meshes.length < 2) { b.geos.forEach((g) => g.dispose()); continue; }
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    for (const m of b.meshes) { m.parent?.remove(m); m.geometry.dispose(); }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.receiveShadow = b.receive;
    mesh.castShadow = b.cast;
    mesh.userData.ownedGeometry = true;
    root.add(mesh);
  }
}

function disposeOwned(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.userData.ownedGeometry) m.geometry.dispose();
  });
}
import { RoadGenerator, RoadLane, RoadIntersection } from './RoadGenerator';
import { CityGenerator } from './CityGenerator';
import { EnvironmentSpawner } from './EnvironmentSpawner';
import { CollisionSystem } from './physics/CollisionSystem';

export interface RoadChunk2D {
  group: THREE.Group;
  chunkKey: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  lanes: RoadLane[];
  intersections: RoadIntersection[];
}

export class ChunkManager {
  /** Bumped whenever a chunk is added or removed, so lane lists can be cached. */
  public version = 0;
  private scene: THREE.Scene;
  private roadGenerator: RoadGenerator;
  private cityGenerator: CityGenerator;
  private environmentSpawner: EnvironmentSpawner;
  private collisionSystem: CollisionSystem;

  public activeChunks: Map<string, RoadChunk2D> = new Map();
  public chunkSize = 80.0;
  // Expansive 5x5 active grid radius (400m x 400m skyline view with zero pop-in)
  public activeRadius = 2;

  // Time-sliced chunk generation queue (spawns 1 chunk per frame max to prevent frame drops)
  private chunkQueue: { cx: number; cz: number }[] = [];
  private queuedSet: Set<string> = new Set();
  private lastCx: number | null = null;
  private lastCz: number | null = null;

  // Reusable Ground & Sidewalk Base Geometry
  private groundMaterial: THREE.MeshStandardMaterial;
  private sharedGroundGeo: THREE.PlaneGeometry;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.roadGenerator = new RoadGenerator();
    this.cityGenerator = new CityGenerator();
    this.environmentSpawner = new EnvironmentSpawner();
    this.collisionSystem = CollisionSystem.getInstance();

    this.groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x064e3b, // Emerald city park green verge
      roughness: 0.9,
      metalness: 0.05,
    });

    this.sharedGroundGeo = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize);
  }

  /**
   * Deterministic seeded hash function
   */
  private getChunkSeed(cx: number, cz: number): number {
    let h = (cx * 374761393 + cz * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  /**
   * Refreshes all active chunks if assets finish loading
   */
  public refreshChunksWithAssets() {
    const entries = [...this.activeChunks.entries()];
    const curCx = this.lastCx ?? 0;
    const curCz = this.lastCz ?? 0;
    for (const [key, chunk] of entries) {
      this.collisionSystem.unregisterChunkColliders(key);
      this.scene.remove(chunk.group);
      disposeOwned(chunk.group);
      this.activeChunks.delete(key);

      const nearPlayer = Math.abs(chunk.cx - curCx) <= 1 && Math.abs(chunk.cz - curCz) <= 1;
      if (nearPlayer) {
        const newChunk = this.createChunk(chunk.cx, chunk.cz);
        this.scene.add(newChunk.group);
        this.activeChunks.set(key, newChunk);
      } else if (!this.queuedSet.has(key)) {
        this.queuedSet.add(key);
        this.chunkQueue.push({ cx: chunk.cx, cz: chunk.cz });
      }
    }
    this.version++;
  }

  /**
   * Updates streaming based on 2D player coordinates (X, Z) and velocities
   */
  public updatePlayerPosition(playerX: number, playerZ: number, speedX: number = 0, speedZ: number = 0) {
    const currentCx = Math.floor(playerX / this.chunkSize);
    const currentCz = Math.floor(playerZ / this.chunkSize);

    // Only recalculate chunk boundaries when player actually crosses a chunk cell or if queue is empty
    const chunkChanged = currentCx !== this.lastCx || currentCz !== this.lastCz;
    if (!chunkChanged && this.chunkQueue.length === 0) {
      return;
    }

    this.lastCx = currentCx;
    this.lastCz = currentCz;

    // Predictive lookahead in velocity directions
    const lookaheadX = speedX > 6 ? 1 : speedX < -6 ? -1 : 0;
    const lookaheadZ = speedZ > 6 ? 1 : speedZ < -6 ? -1 : 0;

    const minCx = currentCx - this.activeRadius;
    const maxCx = currentCx + this.activeRadius + lookaheadX;
    const minCz = currentCz - this.activeRadius;
    const maxCz = currentCz + this.activeRadius + lookaheadZ;

    // 1. Despawn distant chunks (Core Downtown [cx: -1..1, cz: -1..1] is permanently preserved)
    for (const [key, chunk] of this.activeChunks.entries()) {
      const isCoreDowntown = Math.abs(chunk.cx) <= 1 && Math.abs(chunk.cz) <= 1;
      if (
        !isCoreDowntown &&
        (chunk.cx < minCx ||
          chunk.cx > maxCx ||
          chunk.cz < minCz ||
          chunk.cz > maxCz)
      ) {
        this.collisionSystem.unregisterChunkColliders(key);
        this.scene.remove(chunk.group);
        disposeOwned(chunk.group); // free merged road buffers (they were leaking GPU memory)
        this.activeChunks.delete(key);
        this.version++;
        this.queuedSet.delete(key);
      }
    }

    // 2. Queue missing chunks in expanding concentric rings around player
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx},${cz}`;
        if (!this.activeChunks.has(key) && !this.queuedSet.has(key)) {
          this.queuedSet.add(key);
          this.chunkQueue.push({ cx, cz });
        }
      }
    }
  }

  /**
   * Time-sliced processor: builds 1-2 chunks per frame smoothly ahead of player
   */
  public processChunkQueue() {
    if (this.chunkQueue.length === 0) return;

    const batch = this.chunkQueue.length > 3 ? 2 : 1;
    for (let i = 0; i < batch && this.chunkQueue.length > 0; i++) {
      const { cx, cz } = this.chunkQueue.shift()!;
      const key = `${cx},${cz}`;
      this.queuedSet.delete(key);

      if (!this.activeChunks.has(key)) {
        const chunk = this.createChunk(cx, cz);
        this.scene.add(chunk.group);
        this.activeChunks.set(key, chunk);
        this.version++;
      }
    }
  }

  private createChunk(cx: number, cz: number): RoadChunk2D {
    const group = new THREE.Group();
    const centerX = (cx + 0.5) * this.chunkSize;
    const centerZ = (cz + 0.5) * this.chunkSize;
    group.position.set(centerX, 0, centerZ);

    const chunkKey = `${cx},${cz}`;
    const seed = this.getChunkSeed(cx, cz);

    // 1. Base Ground Tile (80m x 80m park green verge)
    const baseGround = new THREE.Mesh(this.sharedGroundGeo, this.groundMaterial);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = 0.0;
    baseGround.receiveShadow = true;
    group.add(baseGround);

    // 2. Road Network & Markings via RoadGenerator
    const roadData = this.roadGenerator.generateRoadsForChunk(cx, cz, this.chunkSize);
    mergeStaticMeshes(roadData.group);
    group.add(roadData.group);

    // 3. Buildings & Static Colliders via CityGenerator
    this.cityGenerator.generateBuildingsForChunk(
      group,
      chunkKey,
      cx,
      cz,
      centerX,
      centerZ,
      seed
    );

    // 4. Props (Trees, Streetlamps, Parked Cars) via EnvironmentSpawner
    this.environmentSpawner.spawnPropsForChunk(
      group,
      chunkKey,
      cx,
      cz,
      centerX,
      centerZ,
      seed
    );
    // Collapse each building lot / prop group (curbs, walls, pillars, benches: mostly boxes)
    // into one mesh per material. Profiling showed ~70% of all draw calls were these boxes.
    for (const child of group.children) {
      if (child !== roadData.group && (child as THREE.Group).isGroup) mergeStaticMeshes(child as THREE.Group);
    }
    // Props that landed on the Grand Ring Boulevard or inside Civic/Game Landmarks are dropped
    for (const child of [...group.children]) {
      if (child === baseGround || child === roadData.group) continue;
      const wx = centerX + child.position.x;
      const wz = centerZ + child.position.z;
      if (isNearRing(wx, wz, 2) || isNearCityLandmark(wx, wz, 14) || isNearGameStation(wx, wz, 14)) {
        group.remove(child);
      }
    }

    return {
      group,
      chunkKey,
      cx,
      cz,
      centerX,
      centerZ,
      lanes: roadData.lanes,
      intersections: roadData.intersections,
    };
  }
}
