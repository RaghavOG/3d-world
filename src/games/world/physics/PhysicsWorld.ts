import RAPIER from '@dimforge/rapier3d-compat';

export class PhysicsWorld {
  private static instance: PhysicsWorld;
  public world!: RAPIER.World;
  public RAPIER!: typeof RAPIER;
  public isReady = false;
  private initPromise: Promise<void> | null = null;

  private constructor() {}

  public static getInstance(): PhysicsWorld {
    if (!PhysicsWorld.instance) {
      PhysicsWorld.instance = new PhysicsWorld();
    }
    return PhysicsWorld.instance;
  }

  public async init(): Promise<void> {
    if (this.isReady) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await RAPIER.init();
      this.RAPIER = RAPIER;
      // Gravity -9.81 m/s^2 downwards
      this.world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
      this.isReady = true;
      console.log('[PhysicsWorld] Rapier 3D initialized successfully.');
    })();

    return this.initPromise;
  }

  public step(delta: number) {
    if (!this.isReady || !this.world) return;
    // Cap physics step delta to prevent instability during frame drops
    const clampedDelta = Math.min(delta, 0.05);
    this.world.timestep = clampedDelta;
    this.world.step();
  }

  public createStaticBox(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rotY: number = 0
  ): RAPIER.RigidBody {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotY !== 0) {
      const q = new this.RAPIER.Quaternion(0, Math.sin(rotY / 2), 0, Math.cos(rotY / 2));
      bodyDesc.setRotation(q);
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2)
      .setFriction(0.7)
      .setRestitution(0.1);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createStaticCylinder(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number
  ): RAPIER.RigidBody {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cylinder(height / 2, radius)
      .setFriction(0.7)
      .setRestitution(0.1);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public createKinematicBox(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number
  ): RAPIER.RigidBody {
    const bodyDesc = this.RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = this.RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2)
      .setFriction(0.5)
      .setRestitution(0.2);
    this.world.createCollider(colliderDesc, body);
    return body;
  }

  public removeRigidBody(body: RAPIER.RigidBody | null | undefined) {
    if (body && this.world && this.isReady) {
      this.world.removeRigidBody(body);
    }
  }
}
