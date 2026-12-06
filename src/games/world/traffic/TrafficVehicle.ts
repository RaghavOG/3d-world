import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { AssetLoader, ASSET_KEYS } from '../AssetLoader';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { getTrafficSignal } from '../RoadGenerator';
import { VoxelAvatar } from '../VoxelAvatar';
import { CAR_SPECS, CarSpec } from '../physics/CarSpecs';

export interface WorldRoadLane {
  id: string;
  worldStart: THREE.Vector3;
  worldEnd: THREE.Vector3;
  direction: THREE.Vector3;
  speedLimit: number;
  length: number;
}

const DRIVER_PALETTES = [
  { hoodieColor: 0x3b82f6, pantsColor: 0x1e293b, hairColor: 0x27272a, headphoneColor: 0x38bdf8 },
  { hoodieColor: 0xef4444, pantsColor: 0x0f172a, hairColor: 0x451a03, headphoneColor: 0xfacc15 },
  { hoodieColor: 0x10b981, pantsColor: 0x1e293b, hairColor: 0x713f12, headphoneColor: 0xf43f5e },
  { hoodieColor: 0xf59e0b, pantsColor: 0x334155, hairColor: 0x18181b, headphoneColor: 0x00f0ff },
  { hoodieColor: 0xa855f7, pantsColor: 0x1e1b4b, hairColor: 0x3f3f46, headphoneColor: 0x10b981 },
];

export class TrafficVehicle {
  public group: THREE.Group;
  public colliderBody: RAPIER.RigidBody | null = null;
  public currentLane: WorldRoadLane;
  public progress = 0; // Distance traveled along currentLane (meters)
  public speed = 0; // Current velocity (m/s)
  public targetSpeed: number;
  public maxSpeed: number;
  public isDespawned = false;
  public isBeingHijacked = false;

  public modelKey: string;
  public spec: CarSpec;
  public driverAvatar: VoxelAvatar | null = null;

  private scene: THREE.Scene;
  private brakeLights: THREE.Mesh[] = [];
  private headlights: THREE.Mesh[] = [];

  constructor(
    scene: THREE.Scene,
    lane: WorldRoadLane,
    initialProgress: number = 0,
    modelKeyIndex: number = 0
  ) {
    this.scene = scene;
    this.currentLane = lane;
    this.progress = initialProgress;

    const modelToSpec: Array<{ key: string; spec: CarSpec }> = [
      { key: ASSET_KEYS.SEDAN_SPORTS, spec: CAR_SPECS[0] },
      { key: ASSET_KEYS.SUV_LUXURY, spec: CAR_SPECS[2] },
      { key: ASSET_KEYS.POLICE, spec: CAR_SPECS[3] },
      { key: ASSET_KEYS.RACE_FUTURE, spec: CAR_SPECS[1] },
    ];
    const chosen = modelToSpec[modelKeyIndex % modelToSpec.length];
    this.modelKey = chosen.key;
    this.spec = chosen.spec;

    this.maxSpeed = Math.min(lane.speedLimit * 0.8, 14 + Math.random() * 6); // 14-20 m/s (~50-70 km/h)
    this.targetSpeed = this.maxSpeed;
    this.speed = this.maxSpeed * 0.85;

    this.group = new THREE.Group();

    // 1. Load Kenney Vehicle Model
    const loader = AssetLoader.getInstance();
    const clonedModel = loader.cloneModel(this.modelKey);

    if (clonedModel) {
      clonedModel.position.set(0, 0, 0);
      this.group.add(clonedModel);
    } else {
      // Procedural fallback car box
      const bodyGeo = new THREE.BoxGeometry(2.1, 1.2, 4.4);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: this.spec.color,
        roughness: 0.3,
        metalness: 0.7,
      });
      const carMesh = new THREE.Mesh(bodyGeo, bodyMat);
      carMesh.position.y = 0.8;
      carMesh.castShadow = true;
      carMesh.receiveShadow = true;
      this.group.add(carMesh);
    }

    // 2. Place a visible City Driver inside the car
    const palette = DRIVER_PALETTES[modelKeyIndex % DRIVER_PALETTES.length];
    this.driverAvatar = new VoxelAvatar(palette);
    this.driverAvatar.setSittingPose(true);
    this.driverAvatar.group.scale.setScalar(0.88);
    this.driverAvatar.group.position.set(-0.22, 0.32, 0.05);
    this.driverAvatar.group.rotation.set(0, 0, 0);
    this.group.add(this.driverAvatar.group);

    // 3. Headlights & Taillights
    const glowGeo = new THREE.BoxGeometry(0.3, 0.15, 0.05);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const hl1 = new THREE.Mesh(glowGeo, headMat);
    hl1.position.set(-0.7, 0.6, 2.15);
    const hl2 = new THREE.Mesh(glowGeo, headMat);
    hl2.position.set(0.7, 0.6, 2.15);
    this.headlights.push(hl1, hl2);

    const tl1 = new THREE.Mesh(glowGeo, tailMat);
    tl1.position.set(-0.7, 0.6, -2.15);
    const tl2 = new THREE.Mesh(glowGeo, tailMat);
    tl2.position.set(0.7, 0.6, -2.15);
    this.brakeLights.push(tl1, tl2);

    this.group.add(hl1, hl2, tl1, tl2);

    // Initial positioning
    const initialPos = this.getPositionAt(this.progress);
    this.group.position.copy(initialPos);
    this.orientAlongLane();

    this.scene.add(this.group);

    // 4. Register Kinematic Collider in Rapier
    const physics = PhysicsWorld.getInstance();
    if (physics.isReady) {
      this.colliderBody = physics.createKinematicBox(
        initialPos.x,
        initialPos.y + 0.6,
        initialPos.z,
        2.2,
        1.3,
        4.6
      );
    }
  }

  /** Detaches the NPC driver from the car cabin so they can be ejected onto the street */
  public detachDriver(): VoxelAvatar | null {
    if (!this.driverAvatar) return null;
    const avatar = this.driverAvatar;
    this.group.remove(avatar.group);
    avatar.group.scale.setScalar(1);
    avatar.setSittingPose(false);
    this.driverAvatar = null;
    return avatar;
  }

  public getPositionAt(progress: number): THREE.Vector3 {
    const t = Math.max(0, Math.min(1, progress / this.currentLane.length));
    return new THREE.Vector3().lerpVectors(
      this.currentLane.worldStart,
      this.currentLane.worldEnd,
      t
    );
  }

  private orientAlongLane() {
    const dir = this.currentLane.direction;
    const angle = Math.atan2(dir.x, dir.z);
    this.group.rotation.y = angle;
  }

  public update(
    delta: number,
    allTraffic: TrafficVehicle[],
    playerPos: THREE.Vector3,
    isDriving: boolean,
    allWorldLanes: WorldRoadLane[]
  ) {
    if (this.isDespawned) return;
    if (this.isBeingHijacked) {
      this.speed = 0;
      return;
    }

    const myPos = this.group.position;

    // 1. Collision avoidance sensing
    let desiredSpeed = this.maxSpeed;
    let isBraking = false;

    // Check distance to player (both on foot when close and when driving ahead)
    const distToPlayer = myPos.distanceTo(playerPos);
    if (distToPlayer < 35) {
      const toPlayer = new THREE.Vector3().subVectors(playerPos, myPos);
      const dot = toPlayer.dot(this.currentLane.direction);
      const lateralDist = Math.abs(toPlayer.cross(this.currentLane.direction).y);

      const stopRange = isDriving ? 14 : 9;
      if (dot > 0 && dot < stopRange && lateralDist < 3.2) {
        desiredSpeed = 0;
        isBraking = true;
      }
    }

    // Check distance to other AI traffic vehicles ahead
    for (const other of allTraffic) {
      if (other === this || other.isDespawned) continue;
      const otherPos = other.group.position;
      const toOther = new THREE.Vector3().subVectors(otherPos, myPos);
      const dot = toOther.dot(this.currentLane.direction);
      const lateralDist = Math.abs(toOther.cross(this.currentLane.direction).y);

      if (dot > 0 && dot < 13 && lateralDist < 2.5) {
        desiredSpeed = Math.min(desiredSpeed, other.speed * 0.7);
        if (dot < 7) desiredSpeed = 0;
        isBraking = true;
      }
    }

    // 2. Traffic Light Intersection Signal Check
    const distToEnd = this.currentLane.length - this.progress;
    if (distToEnd < 15 && distToEnd > 3) {
      const signal = getTrafficSignal();
      const isNorthSouth = Math.abs(this.currentLane.direction.z) > 0.7;
      const mySignal = isNorthSouth ? signal.nsColor : signal.ewColor;

      if (mySignal === 'RED' || mySignal === 'YELLOW') {
        desiredSpeed = 0;
        isBraking = true;
      }
    }

    // Adjust speed smoothly
    if (isBraking) {
      this.speed = Math.max(0, this.speed - delta * 18.0);
    } else {
      this.speed = Math.min(desiredSpeed, this.speed + delta * 9.0);
    }

    // Update taillight glow on brake
    for (const tl of this.brakeLights) {
      (tl.material as THREE.MeshBasicMaterial).color.set(isBraking ? 0xff0000 : 0x7f1d1d);
    }

    // Advance progress along lane
    this.progress += this.speed * delta;

    // Lane transitions
    if (this.progress >= this.currentLane.length) {
      const nextLane = this.findNextLane(allWorldLanes);
      if (nextLane) {
        this.currentLane = nextLane;
        this.progress = 0;
        this.orientAlongLane();
      } else {
        this.isDespawned = true;
        return;
      }
    }

    // Position interpolation
    const newPos = this.getPositionAt(this.progress);
    this.group.position.copy(newPos);

    // Sync kinematic collider in Rapier
    if (this.colliderBody) {
      const q = this.group.quaternion;
      this.colliderBody.setNextKinematicTranslation({
        x: newPos.x,
        y: newPos.y + 0.6,
        z: newPos.z,
      });
      this.colliderBody.setNextKinematicRotation(
        new (PhysicsWorld.getInstance().RAPIER.Quaternion)(q.x, q.y, q.z, q.w)
      );
    }
  }

  private findNextLane(allWorldLanes: WorldRoadLane[]): WorldRoadLane | null {
    const endPoint = this.currentLane.worldEnd;
    const candidates: WorldRoadLane[] = [];

    for (const lane of allWorldLanes) {
      if (lane.id === this.currentLane.id) continue;
      const d = lane.worldStart.distanceTo(endPoint);
      if (d < 1.5) {
        candidates.push(lane);
      }
    }

    if (candidates.length === 0) return null;

    const straightCandidate = candidates.find(
      (c) => c.direction.dot(this.currentLane.direction) > 0.8
    );
    if (straightCandidate && Math.random() < 0.75) {
      return straightCandidate;
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  public dispose() {
    this.isDespawned = true;
    this.scene.remove(this.group);
    if (this.colliderBody) {
      PhysicsWorld.getInstance().removeRigidBody(this.colliderBody);
      this.colliderBody = null;
    }
  }
}
