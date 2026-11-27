import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';

export class VehiclePhysics {
  private physics: PhysicsWorld;
  public body!: RAPIER.RigidBody;
  public collider!: RAPIER.Collider;

  // Vehicle dynamics parameters
  public speed = 0; // Forward scalar speed in m/s
  public maxSpeed = 30.0; // ~108 km/h
  public reverseMaxSpeed = -10.0;
  public acceleration = 32.0; // m/s^2
  public brakeForce = 45.0; // m/s^2
  public lateralGrip = 14.0; // Tire lateral friction coefficient
  public driftGrip = 3.2; // Reduced lateral friction during handbrake drift
  public dragCoeff = 0.04; // Aerodynamic air drag
  public steerAngle = 0;
  public maxSteerAngle = 0.62;
  public steerSpeed = 6.5;

  private currentYaw = 0;

  constructor(initialPosition: THREE.Vector3) {
    this.physics = PhysicsWorld.getInstance();
    this.initBody(initialPosition);
  }

  private initBody(pos: THREE.Vector3) {
    if (!this.physics.isReady) return;

    // 1. Dynamic Rigid Body for the Vehicle Chassis
    const bodyDesc = this.physics.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y + 0.55, pos.z)
      .setLinearDamping(0.3)
      .setAngularDamping(2.0);

    // Lock pitch and roll so the sports car stays upright on roads/curbs while allowing yaw turning
    bodyDesc.enabledRotations(false, true, false);

    this.body = this.physics.world.createRigidBody(bodyDesc);

    // 2. Box Collider for the sports car body (2.2m wide, 0.9m high, 4.4m long)
    const colliderDesc = this.physics.RAPIER.ColliderDesc.cuboid(1.1, 0.45, 2.2)
      .setFriction(0.6)
      .setRestitution(0.12)
      .setMass(1350);

    this.collider = this.physics.world.createCollider(colliderDesc, this.body);
    this.currentYaw = 0;
  }

  /**
   * Updates physics simulation with driving inputs
   */
  public update(
    delta: number,
    throttle: number, // 1 = gas, -1 = brake/reverse, 0 = coast
    steerInput: number, // -1 = left, 1 = right
    handbrake: boolean,
    targetGroup: THREE.Group
  ) {
    if (!this.physics.isReady || !this.body) return;

    // 1. Steering calculation
    if (steerInput !== 0) {
      this.steerAngle = THREE.MathUtils.lerp(
        this.steerAngle,
        -steerInput * this.maxSteerAngle,
        delta * this.steerSpeed
      );
    } else {
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, delta * 8.0);
    }

    // 2. Get current linear velocity from Rapier
    const linvel = this.body.linvel();
    const forwardVec = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      THREE.Object3D.DEFAULT_UP,
      this.currentYaw
    );
    const rightVec = new THREE.Vector3(1, 0, 0).applyAxisAngle(
      THREE.Object3D.DEFAULT_UP,
      this.currentYaw
    );

    // Forward and lateral speed components
    const currentForwardSpeed = linvel.x * forwardVec.x + linvel.z * forwardVec.z;
    const currentLateralSpeed = linvel.x * rightVec.x + linvel.z * rightVec.z;
    this.speed = currentForwardSpeed;

    // 3. Acceleration / Braking Forces
    let targetForwardSpeed = currentForwardSpeed;

    if (throttle > 0) {
      targetForwardSpeed += this.acceleration * delta;
      if (targetForwardSpeed > this.maxSpeed) targetForwardSpeed = this.maxSpeed;
    } else if (throttle < 0) {
      if (currentForwardSpeed > 0.5) {
        targetForwardSpeed = Math.max(0, currentForwardSpeed - this.brakeForce * delta);
      } else {
        targetForwardSpeed = Math.max(this.reverseMaxSpeed, currentForwardSpeed - this.acceleration * 0.7 * delta);
      }
    } else {
      // Natural rolling resistance and air drag
      const drag = this.dragCoeff * currentForwardSpeed * Math.abs(currentForwardSpeed) + 3.5;
      if (currentForwardSpeed > 0) {
        targetForwardSpeed = Math.max(0, currentForwardSpeed - drag * delta);
      } else if (currentForwardSpeed < 0) {
        targetForwardSpeed = Math.min(0, currentForwardSpeed + drag * delta);
      }
    }

    if (handbrake) {
      targetForwardSpeed *= Math.max(0, 1 - 5.0 * delta);
    }

    // 4. Lateral tire grip (cancels lateral drift unless drifting with handbrake)
    const grip = handbrake ? this.driftGrip : this.lateralGrip;
    const newLateralSpeed = THREE.MathUtils.lerp(currentLateralSpeed, 0, Math.min(1.0, grip * delta));

    // 5. Angular steering yaw
    if (Math.abs(this.speed) > 0.2) {
      const turnRate = (this.speed / this.maxSpeed) * this.steerAngle * 2.4;
      this.currentYaw += turnRate * delta;

      const q = new this.physics.RAPIER.Quaternion(
        0,
        Math.sin(this.currentYaw / 2),
        0,
        Math.cos(this.currentYaw / 2)
      );
      this.body.setRotation(q, true);
    }

    // 6. Combine updated forward and lateral velocity vectors
    const newVelocityX = forwardVec.x * targetForwardSpeed + rightVec.x * newLateralSpeed;
    const newVelocityZ = forwardVec.z * targetForwardSpeed + rightVec.z * newLateralSpeed;

    // Preserve vertical velocity (gravity, curb jumps)
    this.body.setLinvel({ x: newVelocityX, y: linvel.y, z: newVelocityZ }, true);

    // 7. Sync Rapier transform back to Three.js vehicle mesh
    const pos = this.body.translation();
    targetGroup.position.set(pos.x, Math.max(0, pos.y - 0.55), pos.z);
    targetGroup.rotation.y = this.currentYaw;

    // Apply dynamic chassis roll during sharp turns
    const rollAngle = -this.steerAngle * (this.speed / this.maxSpeed) * 0.12;
    targetGroup.rotation.z = rollAngle;
  }

  public setPosition(x: number, y: number, z: number, yaw: number = 0) {
    if (this.body) {
      this.body.setTranslation({ x, y: y + 0.55, z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.currentYaw = yaw;
      const q = new this.physics.RAPIER.Quaternion(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
      this.body.setRotation(q, true);
      this.speed = 0;
    }
  }

  public destroy() {
    if (this.body) {
      this.physics.removeRigidBody(this.body);
    }
  }
}
