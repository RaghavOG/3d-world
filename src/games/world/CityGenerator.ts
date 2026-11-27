import * as THREE from 'three';
import { AssetLoader } from './AssetLoader';
import { CollisionSystem } from './physics/CollisionSystem';

export class CityGenerator {
  private assetLoader: AssetLoader;
  private collisionSystem: CollisionSystem;

  constructor() {
    this.assetLoader = AssetLoader.getInstance();
    this.collisionSystem = CollisionSystem.getInstance();
  }

  /**
   * Deterministically populates buildings on sidewalks around roads
   */
  public generateBuildingsForChunk(
    group: THREE.Group,
    chunkKey: string,
    cx: number,
    cz: number,
    chunkCenterX: number,
    chunkCenterZ: number,
    seed: number
  ) {
    // Avoid crowding the Central Entertainment Plaza
    const isPlaza = cx === 0 && (cz === 0 || cz === -1);
    if (isPlaza) return;

    const hasNorthSouthRoad = cx % 2 === 0;
    const hasEastWestRoad = cz % 2 === 0;

    // Building slot positions relative to chunk center
    interface BuildingSlot {
      x: number;
      z: number;
      rotY: number;
    }

    const slots: BuildingSlot[] = [];

    if (hasNorthSouthRoad && !hasEastWestRoad) {
      // Linear Avenue Frontage (Buildings on East and West sidewalks)
      slots.push({ x: -22, z: -24, rotY: Math.PI / 2 });
      slots.push({ x: -22, z: 24, rotY: Math.PI / 2 });
      slots.push({ x: 22, z: -24, rotY: -Math.PI / 2 });
      slots.push({ x: 22, z: 24, rotY: -Math.PI / 2 });
    } else if (!hasNorthSouthRoad && hasEastWestRoad) {
      // Cross-Street Frontage (Buildings on North and South sidewalks)
      slots.push({ x: -24, z: -20, rotY: Math.PI });
      slots.push({ x: 24, z: -20, rotY: Math.PI });
      slots.push({ x: -24, z: 20, rotY: 0 });
      slots.push({ x: 24, z: 20, rotY: 0 });
    } else if (hasNorthSouthRoad && hasEastWestRoad) {
      // 4-Way Intersection Corner Buildings (placed at the 4 quadrant corners)
      slots.push({ x: -24, z: -24, rotY: Math.PI / 4 });
      slots.push({ x: 24, z: -24, rotY: -Math.PI / 4 });
      slots.push({ x: -24, z: 24, rotY: (3 * Math.PI) / 4 });
      slots.push({ x: 24, z: 24, rotY: -(3 * Math.PI) / 4 });
    } else {
      // Interior City Block: Dense Commercial Quad
      slots.push({ x: -18, z: -18, rotY: 0 });
      slots.push({ x: 18, z: -18, rotY: -Math.PI / 2 });
      slots.push({ x: -18, z: 18, rotY: Math.PI / 2 });
      slots.push({ x: 18, z: 18, rotY: Math.PI });
    }

    // Place each building model and register static collision box
    slots.forEach((slot, slotIdx) => {
      const slotSeed = seed + slotIdx * 13;
      const glbBuilding = this.assetLoader.getRandomBuilding(slotSeed);
      const heightVar = Math.abs((slotSeed >> 3) % 7);
      const scaleBase = 15.0;
      const bldgHeight = scaleBase + heightVar;

      if (glbBuilding) {
        glbBuilding.scale.set(scaleBase, bldgHeight, scaleBase);
        glbBuilding.rotation.y = slot.rotY;
        glbBuilding.position.set(slot.x, 0.1, slot.z);
        group.add(glbBuilding);
      } else {
        // Fallback procedural box
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(14, bldgHeight, 14),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
        );
        box.position.set(slot.x, bldgHeight / 2, slot.z);
        box.castShadow = true;
        box.receiveShadow = true;
        group.add(box);
      }

      // Rooftop architectural beacon / neon skyline trim (MeshBasicMaterial: zero shader lighting cost)
      const neonColors = [0x00f0ff, 0xf59e0b, 0xf43f5e, 0x10b981];
      const neonColor = neonColors[Math.abs(slotSeed) % neonColors.length];
      const rooftopTrim = new THREE.Mesh(
        new THREE.BoxGeometry(13.6, 0.35, 13.6),
        new THREE.MeshBasicMaterial({ color: neonColor })
      );
      rooftopTrim.position.set(slot.x, bldgHeight * 0.98, slot.z);
      rooftopTrim.rotation.y = slot.rotY;
      group.add(rooftopTrim);

      // Register static box collider in Rapier physics world (absolute coordinates)
      this.collisionSystem.registerChunkBuilding(
        chunkKey,
        chunkCenterX + slot.x,
        0,
        chunkCenterZ + slot.z,
        14.0,
        bldgHeight,
        14.0,
        slot.rotY
      );
    });
  }
}
