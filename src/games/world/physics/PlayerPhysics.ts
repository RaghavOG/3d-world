import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';

export class PlayerPhysics {
  private physics: PhysicsWorld;
  public body!: RAPIER.RigidBody;
  public collider!: RAPIER.Collider;

  public isGrounded = true;
  private jumpVelocity = 6.8;

  constructor(initialPosition: THREE.Vector3) {
    this.physics = PhysicsWorld.getInstance();
    this.initBody(initialPosition);
  }

  private initBody(pos: THREE.Vector3) {
    if (!this.physics.isReady) return;

    // 1. Dynamic Rigid Body with all 3 rotations locked (upright human avatar)
    const bodyDesc = this.physics.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y + 0.9, pos.z)
      .setLinearDamping(0.2)
      .setCcdEnabled(true);

    bodyDesc.lockRotations();

    this.body = this.physics.world.createRigidBody(bodyDesc);

    // 2. Capsule Collider (height ~1.8m, radius 0.4m)
    // Rapier capsule: halfHeight of the cylindrical part, radius of caps
    const colliderDesc = this.physics.RAPIER.ColliderDesc.capsule(0.5, 0.4)
      .setFriction(0.4)
      .setRestitution(0.0)
      .setMass(75);

    this.collider = this.physics.world.createCollider(colliderDesc, this.body);
  }

  public update(
    delta: number,
    moveDir: THREE.Vector3, // Normalized movement direction
    speed: number, // Target horizontal speed
    jumpPressed: boolean,
    targetGroup: THREE.Group
  ): { isGrounded: boolean } {
    if (!this.physics.isReady || !this.body) return { isGrounded: true };

    const linvel = this.body.linvel();
    const pos = this.body.translation();

    // Ground detection: near ground floor or resting on obstacles (sidewalks, curbs, plazas)
    // Vertical velocity is near resting, and avatar capsule center is near ground plane (0.9m + 0.45m max elevation)
    this.isGrounded = Math.abs(linvel.y) < 0.6 && pos.y <= 1.45;

    let vy = linvel.y;

    // Jump handling
    if (jumpPressed && this.isGrounded) {
      vy = this.jumpVelocity;
      this.isGrounded = false;
    }

    // Horizontal velocity
    const vx = moveDir.x * speed;
    const vz = moveDir.z * speed;

    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    // Sync Rapier position back to Three.js avatar group
    const currentPos = this.body.translation();
    targetGroup.position.set(currentPos.x, Math.max(0, currentPos.y - 0.9), currentPos.z);

    return { isGrounded: this.isGrounded };
  }

  public setPosition(x: number, y: number, z: number) {
    if (this.body) {
      this.body.setTranslation({ x, y: y + 0.9, z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.isGrounded = true;
    }
  }

  public destroy() {
    if (this.body) {
      this.physics.removeRigidBody(this.body);
    }
  }
}
