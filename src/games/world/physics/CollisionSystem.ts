import { isNearRing } from '../RingRoad';
import { isNearCityLandmark, isNearGameStation } from '../CityLandmarks';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';

export class CollisionSystem {
  private static instance: CollisionSystem;
  private physics: PhysicsWorld;
  private chunkColliders: Map<string, RAPIER.RigidBody[]> = new Map();
  private permanentColliders: RAPIER.RigidBody[] = [];
  private stationBodies: Map<string, RAPIER.RigidBody> = new Map();

  private constructor() {
    this.physics = PhysicsWorld.getInstance();
  }

  public static getInstance(): CollisionSystem {
    if (!CollisionSystem.instance) {
      CollisionSystem.instance = new CollisionSystem();
    }
    return CollisionSystem.instance;
  }

  /**
   * Initializes static world ground and permanent landmark colliders
   */
  public initWorldColliders() {
    if (!this.physics.isReady) return;

    // 1. Static Ground Plane at Y = 0
    const groundBody = this.physics.createStaticBox(0, -0.5, 0, 40000, 1.0, 40000);
    this.permanentColliders.push(groundBody);

  }

  /**
   * Solid footprint for a game station building, aligned with the visual mesh at its real position.
   * (Colliders used to be hard-coded at stale coordinates which created invisible walls in the plaza.)
   */
  public registerStation(id: string, x: number, z: number, kind: 'cylinder' | 'box') {
    if (!this.physics.isReady) return;
    if (kind === 'cylinder') {
      const body = this.physics.createStaticCylinder(x, 3.2, z, 11.4, 6.4);
      this.permanentColliders.push(body);
      this.stationBodies.set(id, body);
      // Crimson entrance arch pillars/portal so player stops cleanly at the portal threshold
      const portalBody = this.physics.createStaticBox(x, 2.2, z + 9.6, 5.4, 4.4, 2.6);
      this.permanentColliders.push(portalBody);
    } else {
      const body = this.physics.createStaticBox(x, 4.0, z, 9.6, 8.0, 9.6);
      this.permanentColliders.push(body);
      this.stationBodies.set(id, body);
    }
  }

  /**
   * Solid static collider for a civic/commercial landmark building (Hospital, School, Shop, etc.).
   */
  public registerCivicLandmark(
    x: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rotY: number = 0
  ) {
    if (!this.physics.isReady) return;
    const h = Math.max(height + 2.0, 12.0);
    const body = this.physics.createStaticBox(x, h / 2, z, width + 0.8, h, depth + 0.8, rotY);
    this.permanentColliders.push(body);
  }

  /**
   * Registers static colliders for a specific road chunk (buildings, trees, obstacles)
   */
  public registerChunkBuilding(
    chunkId: string | number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rotY: number = 0
  ) {
    if (!this.physics.isReady) return;
    if (isNearRing(x, z, 2) || isNearCityLandmark(x, z, 14) || isNearGameStation(x, z, 14)) return;

    const key = String(chunkId);
    const body = this.physics.createStaticBox(x, y + height / 2, z, width, height, depth, rotY);
    if (!this.chunkColliders.has(key)) {
      this.chunkColliders.set(key, []);
    }
    this.chunkColliders.get(key)!.push(body);
  }

  public registerChunkTree(
    chunkId: string | number,
    x: number,
    y: number,
    z: number,
    radius: number = 0.45,
    height: number = 3.2
  ) {
    if (!this.physics.isReady) return;
    if (isNearRing(x, z, 2) || isNearCityLandmark(x, z, 14) || isNearGameStation(x, z, 14)) return;

    const key = String(chunkId);
    const body = this.physics.createStaticCylinder(x, y + height / 2, z, radius, height);
    if (!this.chunkColliders.has(key)) {
      this.chunkColliders.set(key, []);
    }
    this.chunkColliders.get(key)!.push(body);
  }

  /**
   * Unregisters and removes all Rapier rigid bodies when a chunk is despawned
   */
  public unregisterChunkColliders(chunkId: string | number) {
    const key = String(chunkId);
    const bodies = this.chunkColliders.get(key);
    if (bodies) {
      bodies.forEach((body) => {
        this.physics.removeRigidBody(body);
      });
      this.chunkColliders.delete(key);
    }
  }

  public clearAll() {
    for (const [key] of this.chunkColliders) {
      this.unregisterChunkColliders(key);
    }
    this.permanentColliders.forEach((b) => {
      this.physics.removeRigidBody(b);
    });
    this.permanentColliders = [];
    this.stationBodies.clear();
  }
}
