import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';

export class VehiclePhysics {
  private physics: PhysicsWorld;
  public body!: RAPIER.RigidBody;
  public collider!: RAPIER.Collider;

  // Vehicle dynamics parameters
  public speed = 0; // Forward scalar speed in m/s
  public maxSpeed = 52.0; // ~187 km/h (endless racing cruising top speed)
  public boostSpeed = 68.0; // ~245 km/h (nitro racing top speed)
  public reverseMaxSpeed = -14.0;
  public acceleration = 34.0; // m/s^2 fast, exhilarating supercar acceleration
  public baseAcceleration = 34.0;
  public boostAccel = 52.0; // m/s^2 nitro surge
  public brakeForce = 45.0; // m/s^2 responsive braking
  public lateralGrip = 14.0; // Tire lateral friction coefficient
  public driftGrip = 2.8; // Reduced lateral friction during handbrake drift
  public dragCoeff = 0.016; // Aerodynamic air drag for high-speed cruising
  public steerAngle = 0;
  public maxSteerAngle = 0.65;
  public steerSpeed = 6.5;

  // Nitro / Boost state
  public isBoosting = false;

  // Drift states
  public isDrifting = false;
  public driftAngle = 0; // Degrees of slip angle (up to 55 degrees)
  public driftPoints = 0;
  public driftComboMultiplier = 1.0;
  private driftTimer = 0;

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
    targetGroup: THREE.Group,
    boostInput: boolean = false
  ) {
    if (!this.physics.isReady || !this.body) return;

    // Clamp delta time to eliminate tab-switch physics instability
    const dt = Math.min(delta, 0.05);

    // 0. Nitro / Boost State & Progressive Gear-based Acceleration
    this.isBoosting = boostInput && throttle > 0;
    const currentTopSpeed = this.isBoosting ? this.boostSpeed : this.maxSpeed;

    // Fast, exhilarating supercar acceleration with smooth progressive gear scaling
    const speedRatio = Math.min(1.0, Math.max(0, this.speed / this.maxSpeed));
    const gearTaper = 1.0 - Math.pow(speedRatio, 2.0) * 0.30;
    const progressiveAccel = this.acceleration * gearTaper;
    const currentAccel = this.isBoosting ? this.boostAccel : progressiveAccel;

    // 1. Steering calculation (Left arrow steerInput=-1 turns Left, Right arrow steerInput=+1 turns Right)
    if (steerInput !== 0) {
      this.steerAngle = THREE.MathUtils.lerp(
        this.steerAngle,
        -steerInput * this.maxSteerAngle,
        dt * this.steerSpeed
      );
    } else {
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, dt * 8.0);
    }

    // 2. Get current linear velocity from Rapier with NaN protection
    const rawLinvel = this.body.linvel();
    const linvel = {
      x: Number.isFinite(rawLinvel?.x) ? rawLinvel.x : 0,
      y: Number.isFinite(rawLinvel?.y) ? rawLinvel.y : 0,
      z: Number.isFinite(rawLinvel?.z) ? rawLinvel.z : 0,
    };
    if (!Number.isFinite(this.currentYaw)) this.currentYaw = 0;

    const forwardVec = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      THREE.Object3D.DEFAULT_UP,
      this.currentYaw
    );
    const rightVec = new THREE.Vector3(1, 0, 0).applyAxisAngle(
      THREE.Object3D.DEFAULT_UP,
      this.currentYaw
    );

    // Forward and lateral speed components
    let currentForwardSpeed = linvel.x * forwardVec.x + linvel.z * forwardVec.z;
    if (!Number.isFinite(currentForwardSpeed)) currentForwardSpeed = 0;
    let currentLateralSpeed = linvel.x * rightVec.x + linvel.z * rightVec.z;
    if (!Number.isFinite(currentLateralSpeed)) currentLateralSpeed = 0;
    this.speed = currentForwardSpeed;

    // 3. Acceleration / Braking Forces
    let targetForwardSpeed = currentForwardSpeed;

    if (throttle > 0) {
      targetForwardSpeed += currentAccel * dt;
      if (targetForwardSpeed > currentTopSpeed) targetForwardSpeed = currentTopSpeed;
    } else if (throttle < 0) {
      if (currentForwardSpeed > 1.0) {
        targetForwardSpeed = Math.max(0, currentForwardSpeed - this.brakeForce * dt);
      } else {
        // Responsive reverse torque to easily back out of wall collisions
        targetForwardSpeed = Math.max(this.reverseMaxSpeed, currentForwardSpeed - this.acceleration * dt);
      }
    } else {
      // Natural rolling resistance and air drag
      const drag = this.dragCoeff * currentForwardSpeed * Math.abs(currentForwardSpeed) + 3.0;
      if (currentForwardSpeed > 0) {
        targetForwardSpeed = Math.max(0, currentForwardSpeed - drag * dt);
      } else if (currentForwardSpeed < 0) {
        targetForwardSpeed = Math.min(0, currentForwardSpeed + drag * dt);
      }
    }
    if (!Number.isFinite(targetForwardSpeed)) targetForwardSpeed = 0;

    // 4. Refined Drift Mechanics:
    // Handbrake + Steering at speed activates power drift, maintaining high forward slide velocity while allowing progressive slip angle up to 55 degrees
    const isInitiatingDrift = handbrake && Math.abs(currentForwardSpeed) > 5.5 && Math.abs(steerInput) > 0.12;
    const isContinuingDrift = this.isDrifting && (handbrake || Math.abs(steerInput) > 0.3) && Math.abs(currentForwardSpeed) > 4.5;
    this.isDrifting = isInitiatingDrift || isContinuingDrift;

    let newLateralSpeed = 0;
    if (this.isDrifting) {
      this.driftTimer += dt;
      // Maintain high forward slide velocity during power drift (minimal speed bleed, powerslide maintains forward momentum)
      const forwardBleedRate = throttle > 0 ? 0.06 : (handbrake ? 0.32 : 0.14);
      targetForwardSpeed *= Math.max(0.85, 1.0 - forwardBleedRate * dt);

      // Low lateral grip allows progressive sideways slip
      const targetSlipVelocity = -steerInput * Math.min(24.0, Math.abs(currentForwardSpeed) * 0.48);
      newLateralSpeed = THREE.MathUtils.lerp(
        currentLateralSpeed,
        targetSlipVelocity,
        Math.min(1.0, this.driftGrip * dt)
      );

      // Progressive slip angle up to 55 degrees
      const rawSlipAngle = Math.atan2(Math.abs(newLateralSpeed), Math.max(2.5, Math.abs(currentForwardSpeed))) * (180 / Math.PI);
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, Math.min(55, rawSlipAngle * 1.4), dt * 8.0);

      // Yield drift points and combo multiplier
      if (this.driftAngle > 8) {
        const pointsIncrement = this.driftAngle * Math.abs(currentForwardSpeed) * dt * 2.8 * this.driftComboMultiplier;
        this.driftPoints += Math.round(pointsIncrement);
        this.driftComboMultiplier = Math.min(5.0, 1.0 + this.driftTimer * 0.55);
      }
    } else {
      this.driftTimer = 0;
      this.driftComboMultiplier = 1.0;
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, 0, dt * 10.0);
      if (handbrake) {
        // Stationary handbrake braking
        targetForwardSpeed *= Math.max(0, 1 - 6.0 * dt);
      }
      newLateralSpeed = THREE.MathUtils.lerp(currentLateralSpeed, 0, Math.min(1.0, this.lateralGrip * dt));
    }

    // 5. Angular steering yaw (allows low-speed turning to easily maneuver away from walls)
    const effectiveSpeed = Math.abs(currentForwardSpeed);
    if (effectiveSpeed > 0.05 || steerInput !== 0) {
      const yawMultiplier = this.isDrifting ? 3.8 : 2.5;
      const speedSteerFactor = Math.max(0.35, Math.min(1.0, effectiveSpeed / 10.0));
      const reverseInvert = currentForwardSpeed < -0.2 ? -1.0 : 1.0;
      const turnRate = speedSteerFactor * this.steerAngle * yawMultiplier * reverseInvert;
      this.currentYaw += turnRate * dt;

      const q = new this.physics.RAPIER.Quaternion(
        0,
        Math.sin(this.currentYaw / 2),
        0,
        Math.cos(this.currentYaw / 2)
      );
      this.body.setRotation(q, true);
    }

    // 6. Combine updated forward and lateral velocity vectors with strict NaN protection
    const safeTargetSpeed = Number.isFinite(targetForwardSpeed) ? targetForwardSpeed : 0;
    const safeLateralSpeed = Number.isFinite(newLateralSpeed) ? newLateralSpeed : 0;

    const newVelocityX = forwardVec.x * safeTargetSpeed + rightVec.x * safeLateralSpeed;
    const newVelocityZ = forwardVec.z * safeTargetSpeed + rightVec.z * safeLateralSpeed;

    const safeVX = Number.isFinite(newVelocityX) ? newVelocityX : 0;
    const safeVY = Number.isFinite(linvel.y) ? Math.max(-25, Math.min(25, linvel.y)) : 0;
    const safeVZ = Number.isFinite(newVelocityZ) ? newVelocityZ : 0;

    // Preserve vertical velocity (gravity, curb jumps)
    this.body.setLinvel({ x: safeVX, y: safeVY, z: safeVZ }, true);

    // 7. Sync Rapier transform back to Three.js vehicle mesh
    const pos = this.body.translation();
    if (Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
      targetGroup.position.set(pos.x, Math.max(0, pos.y - 0.55), pos.z);
    }
    if (Number.isFinite(this.currentYaw)) {
      targetGroup.rotation.y = this.currentYaw;
    }

    // Apply dynamic chassis roll during sharp turns & drifts
    const rollFactor = this.isDrifting ? 0.18 : 0.12;
    const rollAngle = -this.steerAngle * (this.speed / this.maxSpeed) * rollFactor;
    if (Number.isFinite(rollAngle)) {
      targetGroup.rotation.z = rollAngle;
    }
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
