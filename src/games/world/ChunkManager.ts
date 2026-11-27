import * as THREE from 'three';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';

export interface RoadChunk {
  group: THREE.Group;
  chunkIndex: number;
  zCenter: number;
  hasGlbAssets: boolean;
}

export class ChunkManager {
  private scene: THREE.Scene;
  private assetLoader: AssetLoader;
  public activeChunks: Map<number, RoadChunk> = new Map();

  // Endless streaming bounds: 8 chunks ahead (~480m) + 6 chunks behind (~360m) = 840m active span
  public chunkLength = 60.0;
  public visibleChunksAhead = 8;
  public visibleChunksBehind = 6;

  // Shared Materials (reused across all chunks to maintain 60 FPS)
  private roadMaterial: THREE.MeshStandardMaterial;
  private crossroadMaterial: THREE.MeshStandardMaterial;
  private sidewalkMaterial: THREE.MeshStandardMaterial;
  private grassMaterial: THREE.MeshStandardMaterial;
  private stripeYellowMat: THREE.MeshBasicMaterial;
  private stripeWhiteMat: THREE.MeshBasicMaterial;
  private curbMaterial: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.assetLoader = AssetLoader.getInstance();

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
  }

  /**
   * Refreshes all active chunks if assets were loaded asynchronously
   */
  public refreshChunksWithAssets() {
    for (const [index, chunk] of this.activeChunks.entries()) {
      if (!chunk.hasGlbAssets) {
        this.scene.remove(chunk.group);
        const newChunk = this.createChunk(index);
        this.scene.add(newChunk.group);
        this.activeChunks.set(index, newChunk);
      }
    }
  }

  /**
   * Updates streaming based on current player Z coordinate
   */
  public updatePlayerPosition(playerZ: number) {
    const currentChunkIndex = Math.floor(playerZ / this.chunkLength);

    const minIndex = currentChunkIndex - this.visibleChunksBehind;
    const maxIndex = currentChunkIndex + this.visibleChunksAhead;

    // 1. Despawn distant chunks beyond visible horizon
    for (const [index, chunk] of this.activeChunks.entries()) {
      if (index < minIndex || index > maxIndex) {
        this.scene.remove(chunk.group);
        this.activeChunks.delete(index);
      }
    }

    // 2. Spawn incoming chunks ahead and behind seamlessly
    for (let index = minIndex; index <= maxIndex; index++) {
      if (!this.activeChunks.has(index)) {
        const chunk = this.createChunk(index);
        this.scene.add(chunk.group);
        this.activeChunks.set(index, chunk);
      }
    }
  }

  private createChunk(index: number): RoadChunk {
    const group = new THREE.Group();
    const zCenter = (index + 0.5) * this.chunkLength;
    group.position.set(0, 0, zCenter);

    const isIntersection = Math.abs(index) % 2 === 0 && index !== 0;
    const isPlaza = index === 0 || index === -1;

    // 1. Base City Ground Plane (Spanning 170m wide across X so there is never an empty void)
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(170, this.chunkLength),
      this.grassMaterial
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = 0.0;
    baseGround.receiveShadow = true;
    group.add(baseGround);

    // 2. Grand 4-Lane Asphalt Avenue (20m wide x 60m long)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(20, this.chunkLength),
      this.roadMaterial
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    group.add(road);

    // Double Yellow Center Lines (North/South divider)
    const addYellowStripe = (x: number) => {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.2, this.chunkLength),
        this.stripeYellowMat
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.035, 0);
      group.add(stripe);
    };
    addYellowStripe(-0.18);
    addYellowStripe(0.18);

    // White dashed outer lane markings (4 lanes total)
    for (let lz = -this.chunkLength / 2 + 3; lz < this.chunkLength / 2; lz += 7.5) {
      const dash1 = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 3.8), this.stripeWhiteMat);
      dash1.rotation.x = -Math.PI / 2;
      dash1.position.set(-4.8, 0.035, lz);

      const dash2 = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 3.8), this.stripeWhiteMat);
      dash2.rotation.x = -Math.PI / 2;
      dash2.position.set(4.8, 0.035, lz);

      group.add(dash1, dash2);
    }

    // White curbside parking divider lines
    const addParkingStripe = (x: number) => {
      const pLine = new THREE.Mesh(
        new THREE.PlaneGeometry(0.15, this.chunkLength),
        this.stripeWhiteMat
      );
      pLine.rotation.x = -Math.PI / 2;
      pLine.position.set(x, 0.032, 0);
      group.add(pLine);
    };
    addParkingStripe(-8.5);
    addParkingStripe(8.5);

    // 3. Cross-Street Intersections (Every 2nd chunk, spanning X = -85 to +85)
    if (isIntersection) {
      const crossRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(170, 14),
        this.crossroadMaterial
      );
      crossRoad.rotation.x = -Math.PI / 2;
      crossRoad.position.set(0, 0.025, 0);
      crossRoad.receiveShadow = true;
      group.add(crossRoad);

      // Pedestrian Zebra Crosswalks at intersection
      const zebraXOffsets = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
      const addZebra = (zPos: number) => {
        zebraXOffsets.forEach((zx) => {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3.2), this.stripeWhiteMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(zx, 0.036, zPos);
          group.add(bar);
        });
      };
      addZebra(-8.5);
      addZebra(8.5);
    }

    // 4. Concrete Sidewalks with Curbs
    const sidewalkWidth = isPlaza ? 16 : 9;
    const sidewalkX = isPlaza ? 18 : 14.5;

    const leftSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(sidewalkWidth, 0.22, this.chunkLength),
      this.sidewalkMaterial
    );
    leftSidewalk.position.set(-sidewalkX, 0.11, 0);
    leftSidewalk.receiveShadow = true;

    const rightSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(sidewalkWidth, 0.22, this.chunkLength),
      this.sidewalkMaterial
    );
    rightSidewalk.position.set(sidewalkX, 0.11, 0);
    rightSidewalk.receiveShadow = true;

    group.add(leftSidewalk, rightSidewalk);

    // 5. Authentic Kenney GLB Assets
    let hasGlbAssets = false;

    // Add Kenney Trees along curbline
    const treeZs = [-20, 0, 20];
    treeZs.forEach((tz) => {
      this.addKenneyTree(group, -10.8, tz, index * 7 + tz);
      this.addKenneyTree(group, 10.8, tz, index * 11 + tz);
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

    // Add Realistic Kenney Commercial Buildings (Don't crowd the Central Landmark Plaza)
    if (!isPlaza) {
      // Avenue Frontage Buildings
      this.addKenneyBuilding(group, -27, -18, index * 3 + 1, Math.PI / 2);
      this.addKenneyBuilding(group, -27, 18, index * 3 + 2, Math.PI / 2);
      this.addKenneyBuilding(group, 27, -18, index * 5 + 1, -Math.PI / 2);
      this.addKenneyBuilding(group, 27, 18, index * 5 + 2, -Math.PI / 2);

      // Deep cross-street buildings for broad skyline view
      if (isIntersection) {
        this.addKenneyBuilding(group, -54, -18, index * 7 + 1, 0);
        this.addKenneyBuilding(group, -54, 18, index * 7 + 2, Math.PI);
        this.addKenneyBuilding(group, 54, -18, index * 9 + 1, 0);
        this.addKenneyBuilding(group, 54, 18, index * 9 + 2, Math.PI);
      }
      hasGlbAssets = true;
    }

    return { group, chunkIndex: index, zCenter, hasGlbAssets };
  }

  /**
   * Adds an authentic Kenney GLB building or falls back cleanly
   */
  private addKenneyBuilding(
    group: THREE.Group,
    x: number,
    z: number,
    seed: number,
    rotY: number
  ) {
    const glbBuilding = this.assetLoader.getRandomBuilding(seed);

    if (glbBuilding) {
      const heightVar = Math.abs(seed % 6);
      const scaleBase = 15.0;
      glbBuilding.scale.set(scaleBase, scaleBase + heightVar, scaleBase);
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
  }

  /**
   * Adds an authentic Kenney tree with elevated canopy so avatars walk underneath freely
   */
  private addKenneyTree(group: THREE.Group, x: number, z: number, seed: number) {
    const glbTree = this.assetLoader.getRandomTree(seed);

    if (glbTree) {
      // Scale Kenney tree model to realistic 4.8m height
      glbTree.scale.set(3.8, 4.0, 3.8);
      glbTree.position.set(x, 0.2, z);
      // Elevate canopy so head height is clear
      glbTree.position.y = 0.5;
      group.add(glbTree);
    } else {
      // Procedural slim tree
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
      // Procedural lamp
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
      // Face along the avenue direction
      glbCar.rotation.y = x > 0 ? 0 : Math.PI;
      group.add(glbCar);
    }
  }
}
