import * as THREE from 'three';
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
    for (const [key, chunk] of this.activeChunks.entries()) {
      this.collisionSystem.unregisterChunkColliders(key);
      this.scene.remove(chunk.group);
      const newChunk = this.createChunk(chunk.cx, chunk.cz);
      this.scene.add(newChunk.group);
      this.activeChunks.set(key, newChunk);
    }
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
        this.activeChunks.delete(key);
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
