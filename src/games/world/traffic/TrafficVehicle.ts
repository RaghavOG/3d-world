import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { AssetLoader, ASSET_KEYS } from '../AssetLoader';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { getTrafficSignal } from '../RoadGenerator';

export interface WorldRoadLane {
  id: string;
  worldStart: THREE.Vector3;
  worldEnd: THREE.Vector3;
  direction: THREE.Vector3;
  speedLimit: number;
  length: number;
}

export class TrafficVehicle {
  public group: THREE.Group;
  public colliderBody: RAPIER.RigidBody | null = null;
  public currentLane: WorldRoadLane;
  public progress = 0; // Distance traveled along currentLane (meters)
  public speed = 0; // Current velocity (m/s)
  public targetSpeed: number;
  public maxSpeed: number;
  public isDespawned = false;

  private scene: THREE.Scene;
  private modelKey: string;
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

    const vehicleKeys = [
      ASSET_KEYS.SEDAN_SPORTS,
      ASSET_KEYS.SUV_LUXURY,
      ASSET_KEYS.POLICE,
      ASSET_KEYS.RACE_FUTURE,
    ];
    this.modelKey = vehicleKeys[modelKeyIndex % vehicleKeys.length];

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
        color: modelKeyIndex % 2 === 0 ? 0x2563eb : 0xd97706,
        roughness: 0.3,
        metalness: 0.7,
      });
      const carMesh = new THREE.Mesh(bodyGeo, bodyMat);
      carMesh.position.y = 0.8;
      carMesh.castShadow = true;
      carMesh.receiveShadow = true;
      this.group.add(carMesh);
    }

    // 2. Headlights & Taillights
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

    // 3. Register Kinematic Collider in Rapier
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

    const myPos = this.group.position;

    // 1. Collision avoidance sensing
    let desiredSpeed = this.maxSpeed;
    let isBraking = false;

    // Check distance to player vehicle
    const distToPlayer = myPos.distanceTo(playerPos);
    if (distToPlayer < 35) {
      // Check if player is directly ahead of this vehicle
      const toPlayer = new THREE.Vector3().subVectors(playerPos, myPos);
      const dot = toPlayer.dot(this.currentLane.direction);
      const lateralDist = Math.abs(toPlayer.cross(this.currentLane.direction).y);

      if (dot > 0 && dot < 14 && lateralDist < 3.0) {
        // Player is directly ahead in our lane: stop or brake!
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
        // AI car ahead: match their speed or brake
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
      // Try to find continuous lane in next chunk
      const nextLane = this.findNextLane(allWorldLanes);
      if (nextLane) {
        this.currentLane = nextLane;
        this.progress = 0;
        this.orientAlongLane();
      } else {
        // Reached dead end / chunk unloaded: mark for recycle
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
      // Match starts within 1.5 meters of our lane end
      const d = lane.worldStart.distanceTo(endPoint);
      if (d < 1.5) {
        candidates.push(lane);
      }
    }

    if (candidates.length === 0) return null;

    // Prefer lane going in the same direction, or turn at intersection
    const straightCandidate = candidates.find(
      (c) => c.direction.dot(this.currentLane.direction) > 0.8
    );
    if (straightCandidate && Math.random() < 0.75) {
      return straightCandidate;
    }

    // Random turn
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
