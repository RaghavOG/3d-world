import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';

export class CollisionSystem {
  private static instance: CollisionSystem;
  private physics: PhysicsWorld;
  private chunkColliders: Map<string, RAPIER.RigidBody[]> = new Map();
  private permanentColliders: RAPIER.RigidBody[] = [];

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
    const groundBody = this.physics.createStaticBox(0, -0.5, 0, 1600, 1.0, 1600);
    this.permanentColliders.push(groundBody);

    // 2. WWE WrestleColosseum arena static cylinder/box barrier at (0, 2.25, -28)
    const wweArena = this.physics.createStaticCylinder(0, 2.25, -28, 10.5, 4.5);
    this.permanentColliders.push(wweArena);

    // 3. Cyber Arcade at (-22, 3.5, -8)
    const arcade = this.physics.createStaticBox(-22, 3.5, -8, 8.5, 7.0, 8.5);
    this.permanentColliders.push(arcade);

    // 4. Chess Pavilion at (-22, 3.5, 28)
    const chess = this.physics.createStaticBox(-22, 3.5, 28, 8.5, 7.0, 8.5);
    this.permanentColliders.push(chess);

    // 5. Connect 4 Pavilion at (-22, 3.5, 10)
    const connect4 = this.physics.createStaticBox(-22, 3.5, 10, 8.5, 7.0, 8.5);
    this.permanentColliders.push(connect4);

    // 6. Bowling Palace at (22, 3.5, 28)
    const bowling = this.physics.createStaticBox(22, 3.5, 28, 8.5, 7.0, 8.5);
    this.permanentColliders.push(bowling);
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
  }
}
