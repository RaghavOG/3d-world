import * as THREE from 'three';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { CollisionSystem } from './physics/CollisionSystem';

export class EnvironmentSpawner {
  private assetLoader: AssetLoader;
  private collisionSystem: CollisionSystem;

  constructor() {
    this.assetLoader = AssetLoader.getInstance();
    this.collisionSystem = CollisionSystem.getInstance();
  }

  /**
   * Spawns trees, street lamps, and parked cars along sidewalk borders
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
        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, tx, -8.5, seed + tx);
        this.addTree(group, chunkKey, chunkCenterX, chunkCenterZ, tx, 8.5, seed + tx + 9);
      });

      this.addLamp(group, -18, -8.0, Math.PI / 2);
      this.addLamp(group, 18, 8.0, -Math.PI / 2);
    }

    // 3. Parked ambient cars along curbs
    if (hasNorthSouthRoad && Math.abs(cz) % 2 === 1) {
      const parkX = Math.abs(seed % 2) === 0 ? -8.2 : 8.2;
      const parkZ = -14;
      this.addParkedCar(group, parkX, parkZ, seed);
    }
  }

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

  private addParkedCar(group: THREE.Group, x: number, z: number, seed: number) {
    const glbCar = this.assetLoader.getRandomVehicle(seed);
    if (glbCar) {
      glbCar.scale.set(1.35, 1.35, 1.35);
      glbCar.position.set(x, 0.22, z);
      glbCar.rotation.y = x > 0 ? 0 : Math.PI;
      group.add(glbCar);
    }
  }
}
