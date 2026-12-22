import * as THREE from 'three';
import { applySurface } from './SurfaceMaterials';
import { isNearRing } from './RingRoad';
import { isNearCityLandmark, isNearGameStation } from './CityLandmarks';
import { isNearHarborCanal } from './HarborCanal';
import { AssetLoader } from './AssetLoader';
import { CollisionSystem } from './physics/CollisionSystem';

export class CityGenerator {
  private assetLoader: AssetLoader;
  private collisionSystem: CollisionSystem;

  // Shared boundary materials & geometries for lot pads & property walls
  private lotPadGeo: THREE.BoxGeometry;
  private curbGeo: THREE.BoxGeometry;
  private backWallGeo: THREE.BoxGeometry;
  private sideWallGeo: THREE.BoxGeometry;
  private frontWingWallGeo: THREE.BoxGeometry;
  private pillarGeo: THREE.BoxGeometry;
  private beaconGeo: THREE.BoxGeometry;

  private lotPadMat: THREE.MeshStandardMaterial;
  private curbMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.MeshStandardMaterial;
  private pillarMat: THREE.MeshStandardMaterial;
  private beaconMat: THREE.MeshBasicMaterial;

  constructor() {
    this.assetLoader = AssetLoader.getInstance();
    this.collisionSystem = CollisionSystem.getInstance();

    this.lotPadGeo = new THREE.BoxGeometry(20.0, 0.12, 20.0);
    this.curbGeo = new THREE.BoxGeometry(20.4, 0.14, 20.4);
    this.backWallGeo = new THREE.BoxGeometry(20.0, 1.45, 0.6);
    this.sideWallGeo = new THREE.BoxGeometry(0.6, 1.45, 20.0);
    this.frontWingWallGeo = new THREE.BoxGeometry(6.0, 1.45, 0.6);
    this.pillarGeo = new THREE.BoxGeometry(0.6, 1.4, 0.6);
    this.beaconGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);

    this.lotPadMat = applySurface(
      new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.85, metalness: 0.0 }),
      'pavers',
      1 / 4
    );
    this.curbMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.9,
      metalness: 0.1,
    });
    this.wallMat = applySurface(
      new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9, metalness: 0.0 }),
      'wall',
      1 / 2.5
    );
    this.pillarMat = applySurface(
      new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.85, metalness: 0.0 }),
      'wall',
      1 / 2.5
    );
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
    });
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

    // Endless space for long drives / scenic highway corridor
    const isScenicHighway = cz >= 2 && Math.abs(cx) <= 1;
    if (isScenicHighway) return;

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
      slots.push({ x: -24, z: -20, rotY: 0 });
      slots.push({ x: 24, z: -20, rotY: 0 });
      slots.push({ x: -24, z: 20, rotY: Math.PI });
      slots.push({ x: 24, z: 20, rotY: Math.PI });
    } else if (hasNorthSouthRoad && hasEastWestRoad) {
      // 4-Way Intersection Corner Buildings (placed at the 4 quadrant corners)
      slots.push({ x: -24, z: -24, rotY: Math.PI / 4 });
      slots.push({ x: 24, z: -24, rotY: -Math.PI / 4 });
      slots.push({ x: -24, z: 24, rotY: (3 * Math.PI) / 4 });
      slots.push({ x: 24, z: 24, rotY: -(3 * Math.PI) / 4 });
    } else {
      // Interior City Block: leave central corridor clear if S-curve parkway runs through this chunk
      const hasSCurve =
        !((Math.abs(cx) <= 1 && Math.abs(cz) <= 1) || (cz >= 2 && Math.abs(cx) <= 1)) &&
        (cx + cz) % 2 === 0;
      const offset = hasSCurve ? 26 : 18;
      slots.push({ x: -offset, z: -offset, rotY: 0 });
      slots.push({ x: offset, z: -offset, rotY: -Math.PI / 2 });
      slots.push({ x: -offset, z: offset, rotY: Math.PI / 2 });
      slots.push({ x: offset, z: offset, rotY: Math.PI });
    }

    // Place each building model and register static collision box
    slots.forEach((slot, slotIdx) => {
      const worldSlotX = chunkCenterX + slot.x;
      const worldSlotZ = chunkCenterZ + slot.z;
      // Keep the Grand Ring Boulevard, Civic Landmarks & Game Stations clear
      if (
        isNearRing(worldSlotX, worldSlotZ) ||
        isNearHarborCanal(worldSlotX, worldSlotZ, 12) ||
        isNearCityLandmark(worldSlotX, worldSlotZ, 23) ||
        isNearGameStation(worldSlotX, worldSlotZ, 23)
      ) {
        return;
      }
      const slotSeed = seed + slotIdx * 13;
      const glbBuilding = this.assetLoader.getRandomBuilding(slotSeed);
      const heightVar = Math.abs((slotSeed >> 3) % 7);
      const scaleBase = 15.0;
      const bldgHeight = scaleBase + heightVar;

      // 1. Property Boundary & Lot Pad Group
      const lotGroup = new THREE.Group();
      lotGroup.position.set(slot.x, 0, slot.z);
      lotGroup.rotation.y = slot.rotY;

      // Paved lot ground pad (20m x 20m x 0.12m) at y = 0.06 with curb edge trim
      const curb = new THREE.Mesh(this.curbGeo, this.curbMat);
      curb.position.set(0, 0.05, 0);
      curb.receiveShadow = true;
      lotGroup.add(curb);

      const lotPad = new THREE.Mesh(this.lotPadGeo, this.lotPadMat);
      lotPad.position.set(0, 0.06, 0);
      lotPad.receiveShadow = true;
      lotGroup.add(lotPad);

      // Perimeter boundary walls on the 3 outer sides (back, left, right)
      const backWall = new THREE.Mesh(this.backWallGeo, this.wallMat);
      backWall.position.set(0, 0.55, -9.825);
      backWall.castShadow = true;
      backWall.receiveShadow = true;

      const leftWall = new THREE.Mesh(this.sideWallGeo, this.wallMat);
      leftWall.position.set(-9.825, 0.55, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;

      const rightWall = new THREE.Mesh(this.sideWallGeo, this.wallMat);
      rightWall.position.set(9.825, 0.55, 0);
      rightWall.castShadow = true;
      rightWall.receiveShadow = true;

      // Two front wing walls leaving a clear 8m driveway entrance gap (-4m to +4m)
      const frontLeftWall = new THREE.Mesh(this.frontWingWallGeo, this.wallMat);
      frontLeftWall.position.set(-7.0, 0.55, 9.825);
      frontLeftWall.castShadow = true;
      frontLeftWall.receiveShadow = true;

      const frontRightWall = new THREE.Mesh(this.frontWingWallGeo, this.wallMat);
      frontRightWall.position.set(7.0, 0.55, 9.825);
      frontRightWall.castShadow = true;
      frontRightWall.receiveShadow = true;

      // Entrance gate pillars on either side of the driveway opening
      const pillarLeft = new THREE.Mesh(this.pillarGeo, this.pillarMat);
      pillarLeft.position.set(-4.0, 0.7, 9.825);
      pillarLeft.castShadow = true;
      pillarLeft.receiveShadow = true;

      const pillarRight = new THREE.Mesh(this.pillarGeo, this.pillarMat);
      pillarRight.position.set(4.0, 0.7, 9.825);
      pillarRight.castShadow = true;
      pillarRight.receiveShadow = true;

      // Warm glowing lantern beacons atop gate pillars
      const beaconLeft = new THREE.Mesh(this.beaconGeo, this.beaconMat);
      beaconLeft.position.set(-4.0, 1.55, 9.825);

      const beaconRight = new THREE.Mesh(this.beaconGeo, this.beaconMat);
      beaconRight.position.set(4.0, 1.55, 9.825);

      lotGroup.add(
        backWall,
        leftWall,
        rightWall,
        frontLeftWall,
        frontRightWall,
        pillarLeft,
        pillarRight,
        beaconLeft,
        beaconRight
      );

      group.add(lotGroup);

      // Register Rapier static colliders for boundary walls and gate pillars
      const cos = Math.cos(slot.rotY);
      const sin = Math.sin(slot.rotY);
      const registerWall = (lx: number, lz: number, w: number, h: number, d: number) => {
        const wx = chunkCenterX + slot.x + (lx * cos + lz * sin);
        const wz = chunkCenterZ + slot.z + (-lx * sin + lz * cos);
        this.collisionSystem.registerChunkBuilding(
          chunkKey,
          wx,
          0,
          wz,
          w,
          h,
          d,
          slot.rotY
        );
      };

      // 3 Outer Walls (thickened 0.65m colliders to eliminate fast-car tunneling)
      registerWall(0, -9.825, 20.0, 1.5, 0.65); // Back
      registerWall(-9.825, 0, 0.65, 1.5, 20.0); // Left
      registerWall(9.825, 0, 0.65, 1.5, 20.0);  // Right

      // 2 Front Wing Walls
      registerWall(-7.0, 9.825, 6.0, 1.5, 0.65);
      registerWall(7.0, 9.825, 6.0, 1.5, 0.65);

      // 2 Gate Pillars
      registerWall(-4.0, 9.825, 0.6, 1.4, 0.6);
      registerWall(4.0, 9.825, 0.6, 1.4, 0.6);

      // 2. Main Building Structure
      // Collider footprint defaults to the fallback box; GLB buildings use their real bounds
      let colW = 14.0;
      let colD = 14.0;
      let colH = bldgHeight;
      let colOffX = 0;
      let colOffZ = 0;

      if (glbBuilding) {
        glbBuilding.scale.set(scaleBase, bldgHeight, scaleBase);
        glbBuilding.rotation.y = 0;
        glbBuilding.position.set(0, 0, 0);
        glbBuilding.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(glbBuilding);
        if (isFinite(bounds.min.x) && bounds.max.x > bounds.min.x) {
          colW = bounds.max.x - bounds.min.x;
          colD = bounds.max.z - bounds.min.z;
          colH = bounds.max.y + 0.1;
          colOffX = (bounds.max.x + bounds.min.x) / 2;
          colOffZ = (bounds.max.z + bounds.min.z) / 2;
        }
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
      // Pad bounds slightly (+0.8m) so eaves/bay windows never allow avatar or camera entry
      this.collisionSystem.registerChunkBuilding(
        chunkKey,
        chunkCenterX + slot.x + (colOffX * cos + colOffZ * sin),
        0,
        chunkCenterZ + slot.z + (-colOffX * sin + colOffZ * cos),
        Math.max(14.0, colW + 0.8),
        Math.max(15.0, colH),
        Math.max(14.0, colD + 0.8),
        slot.rotY
      );
    });
  }
}
