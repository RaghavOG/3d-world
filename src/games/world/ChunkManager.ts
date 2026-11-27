import * as THREE from 'three';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { CollisionSystem } from './physics/CollisionSystem';

export interface RoadChunk {
  group: THREE.Group;
  chunkIndex: number;
  zCenter: number;
  hasGlbAssets: boolean;
}

export class ChunkManager {
  private scene: THREE.Scene;
  private assetLoader: AssetLoader;
  private collisionSystem: CollisionSystem;
  public activeChunks: Map<number, RoadChunk> = new Map();

  // Endless streaming bounds: 9 chunks ahead (~540m) + 6 chunks behind (~360m)
  public chunkLength = 60.0;
  public visibleChunksAhead = 9;
  public visibleChunksBehind = 6;

  // Background queue for smooth time-sliced chunk generation (1 chunk per frame max)
  private chunkQueue: number[] = [];

  // Shared Materials (reused across all chunks to maintain 60 FPS)
  private roadMaterial: THREE.MeshStandardMaterial;
  private crossroadMaterial: THREE.MeshStandardMaterial;
  private sidewalkMaterial: THREE.MeshStandardMaterial;
  private grassMaterial: THREE.MeshStandardMaterial;
  private stripeYellowMat: THREE.MeshBasicMaterial;
  private stripeWhiteMat: THREE.MeshBasicMaterial;
  private curbMaterial: THREE.MeshStandardMaterial;

  // Pre-allocated Shared Geometries (prevents memory allocation spikes and driving stutter)
  private baseGroundGeo: THREE.PlaneGeometry;
  private roadGeo: THREE.PlaneGeometry;
  private yellowStripeGeo: THREE.PlaneGeometry;
  private whiteDashGeo: THREE.PlaneGeometry;
  private parkingStripeGeo: THREE.PlaneGeometry;
  private crossRoadGeo: THREE.PlaneGeometry;
  private zebraBarGeo: THREE.PlaneGeometry;
  private sidewalkGeo: THREE.BoxGeometry;
  private plazaSidewalkGeo: THREE.BoxGeometry;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.assetLoader = AssetLoader.getInstance();
    this.collisionSystem = CollisionSystem.getInstance();

    this.roadMaterial = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.75,
      metalness: 0.15,
    });

    this.crossroadMaterial = new THREE.MeshStandardMaterial({
      color: 0x182030,
      roughness: 0.8,
      metalness: 0.1,
    });

    this.sidewalkMaterial = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.65,
      metalness: 0.2,
    });

    this.grassMaterial = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      roughness: 0.9,
      metalness: 0.05,
    });

    this.curbMaterial = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.6,
      metalness: 0.3,
    });

    this.stripeYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.stripeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Initialize reusable geometries once
    this.baseGroundGeo = new THREE.PlaneGeometry(170, this.chunkLength);
    this.roadGeo = new THREE.PlaneGeometry(20, this.chunkLength);
    this.yellowStripeGeo = new THREE.PlaneGeometry(0.2, this.chunkLength);
    this.whiteDashGeo = new THREE.PlaneGeometry(0.18, 3.8);
    this.parkingStripeGeo = new THREE.PlaneGeometry(0.15, this.chunkLength);
    this.crossRoadGeo = new THREE.PlaneGeometry(170, 14);
    this.zebraBarGeo = new THREE.PlaneGeometry(1.2, 3.2);
    this.sidewalkGeo = new THREE.BoxGeometry(9, 0.22, this.chunkLength);
    this.plazaSidewalkGeo = new THREE.BoxGeometry(16, 0.22, this.chunkLength);
  }

  /**
   * Refreshes all active chunks if assets were loaded asynchronously
   */
  public refreshChunksWithAssets() {
    for (const [index, chunk] of this.activeChunks.entries()) {
      if (!chunk.hasGlbAssets) {
        this.collisionSystem.unregisterChunkColliders(index);
        this.scene.remove(chunk.group);
        const newChunk = this.createChunk(index);
        this.scene.add(newChunk.group);
        this.activeChunks.set(index, newChunk);
      }
    }
  }

  /**
   * Updates streaming based on current player Z coordinate and velocity
   */
  public updatePlayerPosition(playerZ: number, playerSpeed: number = 0) {
    const currentChunkIndex = Math.floor(playerZ / this.chunkLength);

    // Predictive lookahead: if driving fast forward, stream extra chunks ahead
    const extraAhead = playerSpeed > 10 ? 2 : 0;
    const minIndex = currentChunkIndex - this.visibleChunksBehind;
    const maxIndex = currentChunkIndex + this.visibleChunksAhead + extraAhead;

    // 1. Despawn distant chunks beyond visible horizon
    for (const [index, chunk] of this.activeChunks.entries()) {
      if (index < minIndex || index > maxIndex) {
        this.collisionSystem.unregisterChunkColliders(index);
        this.scene.remove(chunk.group);
        this.activeChunks.delete(index);
      }
    }

    // 2. Queue missing chunks for smooth, stutter-free creation
    for (let index = minIndex; index <= maxIndex; index++) {
      if (!this.activeChunks.has(index) && !this.chunkQueue.includes(index)) {
        this.chunkQueue.push(index);
      }
    }

    // Process at most 1 chunk per call to maintain a locked 60 FPS
    this.processChunkQueue();
  }

  /**
   * Time-sliced chunk processor: spawns 1 chunk per frame to eliminate micro-stutters
   */
  public processChunkQueue() {
    if (this.chunkQueue.length === 0) return;

    const index = this.chunkQueue.shift()!;
    if (!this.activeChunks.has(index)) {
      const chunk = this.createChunk(index);
      this.scene.add(chunk.group);
      this.activeChunks.set(index, chunk);
    }
  }

  private createChunk(index: number): RoadChunk {
    const group = new THREE.Group();
    const zCenter = (index + 0.5) * this.chunkLength;
    group.position.set(0, 0, zCenter);

    const isIntersection = Math.abs(index) % 2 === 0 && index !== 0;
    const isPlaza = index === 0 || index === -1;

    // 1. Base City Ground Plane (Spanning 170m wide across X)
    const baseGround = new THREE.Mesh(this.baseGroundGeo, this.grassMaterial);
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = 0.0;
    baseGround.receiveShadow = true;
    group.add(baseGround);

    // 2. Grand 4-Lane Asphalt Avenue (20m wide x 60m long)
    const road = new THREE.Mesh(this.roadGeo, this.roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    group.add(road);

    // Double Yellow Center Lines (North/South divider)
    const stripe1 = new THREE.Mesh(this.yellowStripeGeo, this.stripeYellowMat);
    stripe1.rotation.x = -Math.PI / 2;
    stripe1.position.set(-0.18, 0.035, 0);

    const stripe2 = new THREE.Mesh(this.yellowStripeGeo, this.stripeYellowMat);
    stripe2.rotation.x = -Math.PI / 2;
    stripe2.position.set(0.18, 0.035, 0);
    group.add(stripe1, stripe2);

    // White dashed outer lane markings (4 lanes total)
    for (let lz = -this.chunkLength / 2 + 3; lz < this.chunkLength / 2; lz += 7.5) {
      const dash1 = new THREE.Mesh(this.whiteDashGeo, this.stripeWhiteMat);
      dash1.rotation.x = -Math.PI / 2;
      dash1.position.set(-4.8, 0.035, lz);

      const dash2 = new THREE.Mesh(this.whiteDashGeo, this.stripeWhiteMat);
      dash2.rotation.x = -Math.PI / 2;
      dash2.position.set(4.8, 0.035, lz);

      group.add(dash1, dash2);
    }

    // White curbside parking divider lines
    const pLine1 = new THREE.Mesh(this.parkingStripeGeo, this.stripeWhiteMat);
    pLine1.rotation.x = -Math.PI / 2;
    pLine1.position.set(-8.5, 0.032, 0);

    const pLine2 = new THREE.Mesh(this.parkingStripeGeo, this.stripeWhiteMat);
    pLine2.rotation.x = -Math.PI / 2;
    pLine2.position.set(8.5, 0.032, 0);
    group.add(pLine1, pLine2);

    // 3. Cross-Street Intersections (Every 2nd chunk, spanning X = -85 to +85)
    if (isIntersection) {
      const crossRoad = new THREE.Mesh(this.crossRoadGeo, this.crossroadMaterial);
      crossRoad.rotation.x = -Math.PI / 2;
      crossRoad.position.set(0, 0.025, 0);
      crossRoad.receiveShadow = true;
      group.add(crossRoad);

      // Pedestrian Zebra Crosswalks at intersection
      const zebraXOffsets = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
      const addZebra = (zPos: number) => {
        zebraXOffsets.forEach((zx) => {
          const bar = new THREE.Mesh(this.zebraBarGeo, this.stripeWhiteMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(zx, 0.036, zPos);
          group.add(bar);
        });
      };
      addZebra(-8.5);
      addZebra(8.5);
    }

    // 4. Concrete Sidewalks with Curbs
    const sidewalkX = isPlaza ? 18 : 14.5;
    const curSidewalkGeo = isPlaza ? this.plazaSidewalkGeo : this.sidewalkGeo;

    const leftSidewalk = new THREE.Mesh(curSidewalkGeo, this.sidewalkMaterial);
    leftSidewalk.position.set(-sidewalkX, 0.11, 0);
    leftSidewalk.receiveShadow = true;

    const rightSidewalk = new THREE.Mesh(curSidewalkGeo, this.sidewalkMaterial);
    rightSidewalk.position.set(sidewalkX, 0.11, 0);
    rightSidewalk.receiveShadow = true;

    group.add(leftSidewalk, rightSidewalk);

    // 5. Authentic Kenney GLB Assets & Rapier Static Colliders
    let hasGlbAssets = false;

    // Add Kenney Trees along curbline with static cylinder colliders
    const treeZs = [-20, 0, 20];
    treeZs.forEach((tz) => {
      this.addKenneyTree(group, index, zCenter, -10.8, tz, index * 7 + tz);
      this.addKenneyTree(group, index, zCenter, 10.8, tz, index * 11 + tz);
    });

    // Add Kenney Streetlamps with actual glowing lights
    this.addKenneyLamp(group, -10.2, -15, 0);
    this.addKenneyLamp(group, 10.2, 15, Math.PI);

    // Add Parked Ambient Vehicles along curbs
    if (Math.abs(index) % 3 === 1) {
      this.addKenneyParkedCar(group, -8.6, -10, index);
    } else if (Math.abs(index) % 3 === 2) {
      this.addKenneyParkedCar(group, 8.6, 12, index + 3);
    }

    // Add Realistic Kenney Commercial Buildings with static Rapier box colliders
    if (!isPlaza) {
      // Avenue Frontage Buildings
      this.addKenneyBuilding(group, index, zCenter, -27, -18, index * 3 + 1, Math.PI / 2);
      this.addKenneyBuilding(group, index, zCenter, -27, 18, index * 3 + 2, Math.PI / 2);
      this.addKenneyBuilding(group, index, zCenter, 27, -18, index * 5 + 1, -Math.PI / 2);
      this.addKenneyBuilding(group, index, zCenter, 27, 18, index * 5 + 2, -Math.PI / 2);

      // Deep cross-street buildings for broad skyline view
      if (isIntersection) {
        this.addKenneyBuilding(group, index, zCenter, -54, -18, index * 7 + 1, 0);
        this.addKenneyBuilding(group, index, zCenter, -54, 18, index * 7 + 2, Math.PI);
        this.addKenneyBuilding(group, index, zCenter, 54, -18, index * 9 + 1, 0);
        this.addKenneyBuilding(group, index, zCenter, 54, 18, index * 9 + 2, Math.PI);
      }
      hasGlbAssets = true;
    }

    return { group, chunkIndex: index, zCenter, hasGlbAssets };
  }

  /**
   * Adds an authentic Kenney GLB building and registers its static Rapier collider
   */
  private addKenneyBuilding(
    group: THREE.Group,
    chunkIndex: number,
    zCenter: number,
    x: number,
    z: number,
    seed: number,
    rotY: number
  ) {
    const glbBuilding = this.assetLoader.getRandomBuilding(seed);
    const heightVar = Math.abs(seed % 6);
    const scaleBase = 15.0;
    const bldgHeight = scaleBase + heightVar;

    if (glbBuilding) {
      glbBuilding.scale.set(scaleBase, bldgHeight, scaleBase);
      glbBuilding.rotation.y = rotY;
      glbBuilding.position.set(x, 0.1, z);
      group.add(glbBuilding);
    } else {
      // Procedural fallback while loading
      const h = 18 + Math.abs(seed % 10);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(14, h, 18),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
      );
      box.position.set(x, h / 2, z);
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
    }

    // Register static box collider in Rapier physics world (absolute world coordinates)
    this.collisionSystem.registerChunkBuilding(
      chunkIndex,
      x,
      0,
      zCenter + z,
      14.0,
      bldgHeight,
      14.0,
      rotY
    );
  }

  /**
   * Adds an authentic Kenney tree and registers a static cylinder collider for the trunk
   */
  private addKenneyTree(
    group: THREE.Group,
    chunkIndex: number,
    zCenter: number,
    x: number,
    z: number,
    seed: number
  ) {
    const glbTree = this.assetLoader.getRandomTree(seed);

    if (glbTree) {
      glbTree.scale.set(3.8, 4.0, 3.8);
      glbTree.position.set(x, 0.2, z);
      glbTree.position.y = 0.5;
      group.add(glbTree);
    } else {
      const trunk = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 2.8, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
      );
      trunk.position.set(x, 1.4, z);
      const leaves = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.2, 2.6),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
      );
      leaves.position.set(x, 3.6, z);
      leaves.castShadow = true;
      group.add(trunk, leaves);
    }

    // Register trunk static cylinder collider (players and cars cannot pass through trunks!)
    this.collisionSystem.registerChunkTree(
      chunkIndex,
      x,
      0,
      zCenter + z,
      0.45,
      3.2
    );
  }

  /**
   * Adds an authentic Kenney curved streetlamp with actual PointLight illumination
   */
  private addKenneyLamp(group: THREE.Group, x: number, z: number, rotY: number) {
    const glbLamp = this.assetLoader.cloneModel(ASSET_KEYS.LIGHT_CURVED);

    if (glbLamp) {
      glbLamp.scale.set(7.0, 7.0, 7.0);
      glbLamp.position.set(x, 0.2, z);
      glbLamp.rotation.y = rotY;
      group.add(glbLamp);

      // Night illumination point light
      const lampLight = new THREE.PointLight(0x00f0ff, 0.6, 16);
      lampLight.position.set(x, 4.8, z);
      group.add(lampLight);
    } else {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8),
        this.curbMaterial
      );
      pole.position.set(x, 2.4, z);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      );
      bulb.position.set(x, 4.8, z);
      group.add(pole, bulb);
    }
  }

  /**
   * Adds an authentic parked Kenney vehicle along the roadside curb
   */
  private addKenneyParkedCar(group: THREE.Group, x: number, z: number, seed: number) {
    const glbCar = this.assetLoader.getRandomVehicle(seed);
    if (glbCar) {
      glbCar.scale.set(1.35, 1.35, 1.35);
      glbCar.position.set(x, 0.22, z);
      glbCar.rotation.y = x > 0 ? 0 : Math.PI;
      group.add(glbCar);
    }
  }
}
