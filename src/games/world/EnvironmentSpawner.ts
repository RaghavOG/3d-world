import * as THREE from 'three';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { CollisionSystem } from './physics/CollisionSystem';
import { isNearHarborCanal } from './HarborCanal';

export class EnvironmentSpawner {
  private assetLoader: AssetLoader;
  private collisionSystem: CollisionSystem;

  // Reusable materials & geometries for Scenic Highway props
  private vergeWhiteMat: THREE.MeshStandardMaterial;
  private vergeBlackMat: THREE.MeshStandardMaterial;
  private vergeReflectorMat: THREE.MeshBasicMaterial;
  private fenceWoodMat: THREE.MeshStandardMaterial;

  private bridgeDeckMat: THREE.MeshStandardMaterial;
  private bridgePierMat: THREE.MeshStandardMaterial;
  private bridgeRailMat: THREE.MeshStandardMaterial;
  private bridgeRoadMat: THREE.MeshStandardMaterial;
  private bridgeStripeMat: THREE.MeshBasicMaterial;

  private pineTrunkMat: THREE.MeshStandardMaterial;
  private pineFoliageMat: THREE.MeshStandardMaterial;
  private boulderMat: THREE.MeshStandardMaterial;

  private vergePostGeo: THREE.CylinderGeometry;
  private vergeCapGeo: THREE.CylinderGeometry;
  private vergeReflectorGeo: THREE.CylinderGeometry;
  private fencePostGeo: THREE.BoxGeometry;
  private pineTrunkGeo: THREE.BoxGeometry;
  private pineCone1Geo: THREE.ConeGeometry;
  private pineCone2Geo: THREE.ConeGeometry;
  private pineCone3Geo: THREE.ConeGeometry;
  private boulderGeo: THREE.DodecahedronGeometry;

  constructor() {
    this.assetLoader = AssetLoader.getInstance();
    this.collisionSystem = CollisionSystem.getInstance();

    // Materials
    this.vergeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    this.vergeBlackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    this.vergeReflectorMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.fenceWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, metalness: 0.05 });

    this.bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    this.bridgePierMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    this.bridgeRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });
    this.bridgeRoadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    this.bridgeStripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    this.pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    this.pineFoliageMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.75 });
    this.boulderMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.1 });

    // Geometries
    this.vergePostGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8);
    this.vergeCapGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.18, 8);
    this.vergeReflectorGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8);
    this.fencePostGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
    this.pineTrunkGeo = new THREE.BoxGeometry(0.45, 3.0, 0.45);
    this.pineCone1Geo = new THREE.ConeGeometry(2.4, 2.2, 7);
    this.pineCone2Geo = new THREE.ConeGeometry(1.8, 2.0, 7);
    this.pineCone3Geo = new THREE.ConeGeometry(1.2, 1.6, 7);
    this.boulderGeo = new THREE.DodecahedronGeometry(1.0, 0);
  }

  /**
   * Deterministic 2D hash [0, 1)
   */
  private hash2D(seed: number, index: number): number {
    let h = (seed + index * 374761393) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /**
   * Spawns trees, street lamps, and parked cars along sidewalk borders,
   * or scenic highway verge markers, fences, bridges, and nature along South corridor.
   */
  public spawnPropsForChunk(
    group: THREE.Group,
    chunkKey: string,
    cx: number,
    cz: number,
    chunkCenterX: number,
    chunkCenterZ: number,
    seed: number
  ) {
    // Check for Scenic Highway corridor (South corridor)
    const isScenicHighway = cz >= 2 && Math.abs(cx) <= 1;
    if (isScenicHighway) {
      this.spawnScenicHighway(
        group,
        chunkKey,
        cx,
        cz,
        chunkCenterX,
        chunkCenterZ,
        seed
      );
      return;
    }

    const hasNorthSouthRoad = cx % 2 === 0;
    const hasEastWestRoad = cz % 2 === 0;

    // 1. Street Trees along sidewalk verges
    if (hasNorthSouthRoad) {
      const treeOffsetsZ = [-26, -10, 10, 26];
      treeOffsetsZ.forEach((tz) => {
        // Skip tree near intersection box
        if (hasEastWestRoad && Math.abs(tz) < 14) return;

        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, -10.5, tz, seed + tz);
        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, 10.5, tz, seed + tz + 7);
      });

      // Street Lamps
      const lampZ = hasEastWestRoad ? 18 : 12;
      this.addLamp(group, -10.0, -lampZ, 0);
      this.addLamp(group, 10.0, lampZ, Math.PI);
    }

    // 2. Cross-street trees and lamps
    if (hasEastWestRoad && !hasNorthSouthRoad) {
      const treeOffsetsX = [-26, -10, 10, 26];
      treeOffsetsX.forEach((tx) => {
        if (isNearHarborCanal(chunkCenterX + tx, chunkCenterZ, 6)) return;
        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, tx, -8.5, seed + tx);
        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, tx, 8.5, seed + tx + 9);
      });

      if (!isNearHarborCanal(chunkCenterX - 18, chunkCenterZ, 6)) this.addLamp(group, -18, -8.0, Math.PI / 2);
      if (!isNearHarborCanal(chunkCenterX + 18, chunkCenterZ, 6)) this.addLamp(group, 18, 8.0, -Math.PI / 2);
    }

    // 3. Parked ambient cars along curbs
    if (hasNorthSouthRoad && Math.abs(cz) % 2 === 1) {
      const parkX = Math.abs(seed % 2) === 0 ? -8.2 : 8.2;
      const parkZ = -14;
      this.addParkedCar(group, chunkKey, chunkCenterX, chunkCenterZ, parkX, parkZ, seed);
    }
  }

  // ==========================================
  // SCENIC HIGHWAY CORRIDOR SPAWNING
  // ==========================================

  private spawnScenicHighway(
    group: THREE.Group,
    chunkKey: string,
    cx: number,
    cz: number,
    chunkCenterX: number,
    chunkCenterZ: number,
    seed: number
  ) {
    const isCentralHighway = cx === 0;

    if (isCentralHighway) {
      const isBridgeChunk = cz % 4 === 0;

      // 1. Highway Overpass Arch Bridge (every 4 chunks at chunk center z = 0 with clearance 6.5m)
      if (isBridgeChunk) {
        this.addHighwayOverpassBridge(group, chunkKey, chunkCenterX, chunkCenterZ);
      }

      // 2. Roadside Verge Reflector Guide Posts at x = -8.6m and x = 8.6m every 16m along Z
      const zOffsets = [-32, -16, 0, 16, 32];
      zOffsets.forEach((z) => {
        // Leave bridge pier clearance at z = 0
        if (isBridgeChunk && Math.abs(z) < 4) return;
        this.addVergeGuidePost(group, -8.6, z);
        this.addVergeGuidePost(group, 8.6, z);
      });

      // 3. Wooden Post-and-Rail Fences along road shoulders
      this.addScenicHighwayFences(group, chunkKey, chunkCenterX, chunkCenterZ, isBridgeChunk);

      // 4. Scattered Pine Trees and Boulders along the green rolling shoulders
      this.addHighwayShoulderScenery(group, chunkKey, chunkCenterX, chunkCenterZ, seed, true);
    } else {
      // Flanking countryside landscape chunks (cx === -1 or cx === 1)
      this.addHighwayShoulderScenery(group, chunkKey, chunkCenterX, chunkCenterZ, seed, false);
    }
  }

  private addVergeGuidePost(group: THREE.Group, x: number, z: number) {
    const glbMarker = (ASSET_KEYS as Record<string, string>).VERGE_MARKER
      ? this.assetLoader.cloneModel((ASSET_KEYS as Record<string, string>).VERGE_MARKER)
      : null;

    if (glbMarker) {
      glbMarker.scale.set(1.5, 1.5, 1.5);
      glbMarker.position.set(x, 0.05, z);
      group.add(glbMarker);
      return;
    }

    // Procedural white post with black top and bright orange reflector strip
    const post = new THREE.Mesh(this.vergePostGeo, this.vergeWhiteMat);
    post.position.set(x, 0.5, z);
    post.castShadow = true;

    const cap = new THREE.Mesh(this.vergeCapGeo, this.vergeBlackMat);
    cap.position.set(x, 0.91, z);

    const reflector = new THREE.Mesh(this.vergeReflectorGeo, this.vergeReflectorMat);
    reflector.position.set(x, 0.74, z);

    group.add(post, cap, reflector);
  }

  private addScenicHighwayFences(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    isBridgeChunk: boolean
  ) {
    const fenceSides = [-11.2, 11.2];

    fenceSides.forEach((fenceX) => {
      if (isBridgeChunk) {
        // Two fence runs leaving middle 12m gap for bridge abutments (-6 to +6)
        this.addFenceRun(group, chunkKey, chunkCenterX, chunkCenterZ, fenceX, -36, -6);
        this.addFenceRun(group, chunkKey, chunkCenterX, chunkCenterZ, fenceX, 6, 36);
      } else {
        // Continuous run from -36 to +36
        this.addFenceRun(group, chunkKey, chunkCenterX, chunkCenterZ, fenceX, -36, 36);
      }
    });
  }

  private addFenceRun(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    fenceX: number,
    startZ: number,
    endZ: number
  ) {
    const length = endZ - startZ;
    const centerZ = (startZ + endZ) / 2;

    // Vertical wooden posts every 4 meters
    for (let pz = startZ; pz <= endZ; pz += 4) {
      const post = new THREE.Mesh(this.fencePostGeo, this.fenceWoodMat);
      post.position.set(fenceX, 0.575, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
    }

    // Two horizontal wooden rails
    const railGeo = new THREE.BoxGeometry(0.08, 0.1, length);

    const lowerRail = new THREE.Mesh(railGeo, this.fenceWoodMat);
    lowerRail.position.set(fenceX, 0.45, centerZ);
    lowerRail.castShadow = true;
    lowerRail.receiveShadow = true;

    const upperRail = new THREE.Mesh(railGeo, this.fenceWoodMat);
    upperRail.position.set(fenceX, 0.85, centerZ);
    upperRail.castShadow = true;
    upperRail.receiveShadow = true;

    group.add(lowerRail, upperRail);

    // Register static collider in Rapier
    this.collisionSystem.registerChunkBuilding(
      chunkKey,
      chunkCenterX + fenceX,
      0,
      chunkCenterZ + centerZ,
      0.3,
      1.15,
      length
    );
  }

  private addHighwayOverpassBridge(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number
  ) {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(0, 0, 0);

    // 1. Deck slab (34m wide along X, 1.0m thick, 9m deep along Z)
    // Clearance height = 6.5m => deck bottom at 6.5, top at 7.5
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(34.0, 1.0, 9.0),
      this.bridgeDeckMat
    );
    deck.position.set(0, 7.0, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridgeGroup.add(deck);

    // Asphalt surface on deck
    const asphalt = new THREE.Mesh(
      new THREE.BoxGeometry(34.0, 0.04, 7.8),
      this.bridgeRoadMat
    );
    asphalt.position.set(0, 7.52, 0);
    bridgeGroup.add(asphalt);

    // Center yellow divider line
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(34.0, 0.02, 0.2),
      this.bridgeStripeMat
    );
    stripe.position.set(0, 7.55, 0);
    bridgeGroup.add(stripe);

    // North & South Guardrails
    const railNorth = new THREE.Mesh(
      new THREE.BoxGeometry(34.0, 1.0, 0.3),
      this.bridgeRailMat
    );
    railNorth.position.set(0, 8.0, 4.35);
    railNorth.castShadow = true;

    const railSouth = new THREE.Mesh(
      new THREE.BoxGeometry(34.0, 1.0, 0.3),
      this.bridgeRailMat
    );
    railSouth.position.set(0, 8.0, -4.35);
    railSouth.castShadow = true;

    bridgeGroup.add(railNorth, railSouth);

    // 2. Concrete Support Piers / Abutments at x = -13.0 and x = +13.0
    const pierGeo = new THREE.BoxGeometry(2.8, 6.5, 8.5);

    const leftPier = new THREE.Mesh(pierGeo, this.bridgePierMat);
    leftPier.position.set(-13.0, 3.25, 0);
    leftPier.castShadow = true;
    leftPier.receiveShadow = true;

    const rightPier = new THREE.Mesh(pierGeo, this.bridgePierMat);
    rightPier.position.set(13.0, 3.25, 0);
    rightPier.castShadow = true;
    rightPier.receiveShadow = true;

    bridgeGroup.add(leftPier, rightPier);

    // 3. Arch Chamfer Support Braces
    const braceGeo = new THREE.BoxGeometry(4.2, 0.65, 8.5);

    const leftBrace = new THREE.Mesh(braceGeo, this.bridgePierMat);
    leftBrace.position.set(-10.8, 5.8, 0);
    leftBrace.rotation.z = -0.32;
    leftBrace.castShadow = true;

    const rightBrace = new THREE.Mesh(braceGeo, this.bridgePierMat);
    rightBrace.position.set(10.8, 5.8, 0);
    rightBrace.rotation.z = 0.32;
    rightBrace.castShadow = true;

    bridgeGroup.add(leftBrace, rightBrace);

    group.add(bridgeGroup);

    // 4. Register Rapier Physics Colliders
    // Support Piers
    this.collisionSystem.registerChunkBuilding(
      chunkKey,
      chunkCenterX - 13.0,
      0,
      chunkCenterZ,
      2.8,
      6.5,
      8.5
    );
    this.collisionSystem.registerChunkBuilding(
      chunkKey,
      chunkCenterX + 13.0,
      0,
      chunkCenterZ,
      2.8,
      6.5,
      8.5
    );

    // Deck slab
    this.collisionSystem.registerChunkBuilding(
      chunkKey,
      chunkCenterX,
      6.5,
      chunkCenterZ,
      34.0,
      1.0,
      9.0
    );
  }

  private addPineTree(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    x: number,
    z: number
  ) {
    const trunk = new THREE.Mesh(this.pineTrunkGeo, this.pineTrunkMat);
    trunk.position.set(x, 1.5, z);
    trunk.castShadow = true;

    const cone1 = new THREE.Mesh(this.pineCone1Geo, this.pineFoliageMat);
    cone1.position.set(x, 2.5, z);
    cone1.castShadow = true;

    const cone2 = new THREE.Mesh(this.pineCone2Geo, this.pineFoliageMat);
    cone2.position.set(x, 3.7, z);
    cone2.castShadow = true;

    const cone3 = new THREE.Mesh(this.pineCone3Geo, this.pineFoliageMat);
    cone3.position.set(x, 4.8, z);
    cone3.castShadow = true;

    group.add(trunk, cone1, cone2, cone3);

    // Register static trunk cylinder collider
    this.collisionSystem.registerChunkTree(
      chunkKey,
      chunkCenterX + x,
      0,
      chunkCenterZ + z,
      0.45,
      3.0
    );
  }

  private addBoulder(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    x: number,
    z: number,
    radius: number,
    rotY: number
  ) {
    const boulder = new THREE.Mesh(this.boulderGeo, this.boulderMat);
    boulder.scale.set(radius * 1.25, radius * 0.75, radius * 1.15);
    boulder.position.set(x, radius * 0.75 * 0.45, z);
    boulder.rotation.set(0.1, rotY, 0.1);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);

    // Register static box collider for boulder
    this.collisionSystem.registerChunkBuilding(
      chunkKey,
      chunkCenterX + x,
      0,
      chunkCenterZ + z,
      radius * 1.8,
      radius * 1.0,
      radius * 1.8
    );
  }

  private addHighwayShoulderScenery(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    seed: number,
    isCentralHighway: boolean
  ) {
    if (isCentralHighway) {
      // Shoulders on Left (-35 to -15) and Right (15 to 35)
      for (let i = 0; i < 4; i++) {
        // Left pine
        const lpx = -16 - this.hash2D(seed, i * 8 + 1) * 16;
        const lpz = -32 + this.hash2D(seed, i * 8 + 2) * 64;
        this.addPineTree(group, chunkKey, chunkCenterX, chunkCenterZ, lpx, lpz);

        // Right pine
        const rpx = 16 + this.hash2D(seed, i * 8 + 3) * 16;
        const rpz = -32 + this.hash2D(seed, i * 8 + 4) * 64;
        this.addPineTree(group, chunkKey, chunkCenterX, chunkCenterZ, rpx, rpz);
      }

      for (let i = 0; i < 3; i++) {
        // Left boulder
        const lbx = -17 - this.hash2D(seed, i * 6 + 11) * 15;
        const lbz = -30 + this.hash2D(seed, i * 6 + 12) * 60;
        const lRadius = 1.2 + this.hash2D(seed, i * 6 + 13) * 1.0;
        const lRot = this.hash2D(seed, i * 6 + 14) * Math.PI * 2;
        this.addBoulder(group, chunkKey, chunkCenterX, chunkCenterZ, lbx, lbz, lRadius, lRot);

        // Right boulder
        const rbx = 17 + this.hash2D(seed, i * 6 + 15) * 15;
        const rbz = -30 + this.hash2D(seed, i * 6 + 16) * 60;
        const rRadius = 1.2 + this.hash2D(seed, i * 6 + 17) * 1.0;
        const rRot = this.hash2D(seed, i * 6 + 18) * Math.PI * 2;
        this.addBoulder(group, chunkKey, chunkCenterX, chunkCenterZ, rbx, rbz, rRadius, rRot);
      }
    } else {
      // Outer open countryside landscape chunks
      for (let i = 0; i < 7; i++) {
        const px = -32 + this.hash2D(seed, i * 5 + 1) * 64;
        const pz = -32 + this.hash2D(seed, i * 5 + 2) * 64;
        this.addPineTree(group, chunkKey, chunkCenterX, chunkCenterZ, px, pz);
      }

      for (let i = 0; i < 5; i++) {
        const bx = -30 + this.hash2D(seed, i * 5 + 10) * 60;
        const bz = -30 + this.hash2D(seed, i * 5 + 11) * 60;
        const radius = 1.3 + this.hash2D(seed, i * 5 + 12) * 1.1;
        const rot = this.hash2D(seed, i * 5 + 13) * Math.PI * 2;
        this.addBoulder(group, chunkKey, chunkCenterX, chunkCenterZ, bx, bz, radius, rot);
      }
    }
  }

  // ==========================================
  // URBAN PROPS SPAWNING (Standard City Chunks)
  // ==========================================

  private addTree(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    x: number,
    z: number,
    seed: number
  ) {
    const glbTree = this.assetLoader.getRandomTree(seed);

    if (glbTree) {
      glbTree.scale.set(3.8, 4.0, 3.8);
      glbTree.position.set(x, 0.5, z);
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

    // Register static trunk cylinder collider (players and cars cannot pass through trunks)
    this.collisionSystem.registerChunkTree(
      chunkKey,
      chunkCenterX + x,
      0,
      chunkCenterZ + z,
      0.45,
      3.2
    );
  }

  private addLamp(group: THREE.Group, x: number, z: number, rotY: number) {
    const glbLamp = this.assetLoader.cloneModel(ASSET_KEYS.LIGHT_CURVED);

    if (glbLamp) {
      glbLamp.scale.set(7.0, 7.0, 7.0);
      glbLamp.position.set(x, 0.2, z);
      glbLamp.rotation.y = rotY;
      group.add(glbLamp);

      // Lightweight glowing emissive neon bulb (zero lighting shader cost!)
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      );
      bulb.position.set(x, 4.6, z);
      group.add(bulb);
    } else {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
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

  private addParkedCar(
    group: THREE.Group,
    chunkKey: string,
    chunkCenterX: number,
    chunkCenterZ: number,
    x: number,
    z: number,
    seed: number
  ) {
    const glbCar = this.assetLoader.getRandomVehicle(seed);
    if (glbCar) {
      const rotY = x > 0 ? 0 : Math.PI;
      glbCar.scale.set(1.35, 1.35, 1.35);
      glbCar.position.set(x, 0.22, z);
      glbCar.rotation.y = rotY;
      group.add(glbCar);

      // Solid collider so players & driving cars cannot clip through curbside vehicles
      this.collisionSystem.registerChunkBuilding(
        chunkKey,
        chunkCenterX + x,
        0,
        chunkCenterZ + z,
        2.1,
        1.5,
        4.4,
        rotY
      );
    }
  }
}
