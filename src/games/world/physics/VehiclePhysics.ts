import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PhysicsWorld } from './PhysicsWorld';
import { CarSpec, CAR_SPECS } from './CarSpecs';

/**
 * Arcade-realistic car model on top of a single Rapier dynamic body.
 *
 *  - Longitudinal: engine torque curve per gear (with shift cut + throttle ramp),
 *    aerodynamic/rolling drag, engine braking, ABS-style braking and reverse.
 *  - Lateral: world velocity is preserved while the car yaws (bicycle model), and tyre
 *    grip bleeds the sideways component off. That produces natural understeer, slip
 *    angles and handbrake drifts without scripted slide velocities.
 *  - Walls are handled by Rapier (CCD on) - we read the post-collision velocity every frame.
 */
export class VehiclePhysics {
  private physics: PhysicsWorld;
  public body!: RAPIER.RigidBody;
  public collider!: RAPIER.Collider;

  public spec: CarSpec = CAR_SPECS[0];

  // Exposed dynamics (HUD / audio / visuals)
  public speed = 0; // signed forward speed (m/s)
  public maxSpeed = CAR_SPECS[0].maxSpeed;
  public boostSpeed = CAR_SPECS[0].boostSpeed;
  public steerAngle = 0; // + = left (yaw increases)
  public isBoosting = false;
  public nitroFuel = 100; // 0..100 rechargeable via cruise/drift or HyperCharge EV Station
  public turboUpgrade = false;
  public twinNitroUpgrade = false;
  public gear = 1;
  public rpm = 0; // 0..1

  // Drift state
  public isDrifting = false;
  public driftAngle = 0;
  public driftPoints = 0;
  public driftComboMultiplier = 1.0;
  private driftTimer = 0;
  private driftSessionPoints = 0;
  private pendingDriftBank = 0;

  public consumeBankedDrift(): number {
    const val = this.pendingDriftBank;
    this.pendingDriftBank = 0;
    return val;
  }

  private currentYaw = 0;
  private halfY = 0.45;
  private throttleSmooth = 0;
  private shiftTimer = 0;
  private lastGearIdx = 0;
  private expectedHorizSpeed = 0;
  private pendingImpact = 0;
  private active = false;

  constructor(initialPosition: THREE.Vector3, spec: CarSpec = CAR_SPECS[0]) {
    this.physics = PhysicsWorld.getInstance();
    this.initBody(initialPosition, spec);
  }

  private initBody(pos: THREE.Vector3, spec: CarSpec) {
    if (!this.physics.isReady) return;
    this.halfY = spec.halfExtents[1];

    const bodyDesc = this.physics.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y + this.halfY + 0.02, pos.z)
      .setLinearDamping(0.0)
      .setAngularDamping(4.0)
      .setCcdEnabled(true); // 60+ m/s would otherwise tunnel through thin walls

    // Only yaw is free: the car stays upright, steering is driven by us
    bodyDesc.enabledRotations(false, true, false);
    this.body = this.physics.world.createRigidBody(bodyDesc);
    this.createCollider(spec);
    this.applySpec(spec);
    this.setActive(false);
  }

  private createCollider(spec: CarSpec) {
    if (this.collider) {
      this.physics.world.removeCollider(this.collider, true);
    }
    const [hx, hy, hz] = spec.halfExtents;
    const desc = this.physics.RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      // Tyre friction is modelled by us (grip/drag); the contact solver must not add its own,
      // otherwise the ground silently eats ~4 m/s^2 and walls grab the car.
      .setFriction(0)
      .setFrictionCombineRule(this.physics.RAPIER.CoefficientCombineRule.Min)
      .setRestitution(0.1)
      .setMass(spec.mass);
    this.collider = this.physics.world.createCollider(desc, this.body);
    this.halfY = hy;
  }

  /** Switch handling & collision shape to another car's specification */
  public applySpec(spec: CarSpec) {
    this.spec = spec;
    this.maxSpeed = spec.maxSpeed;
    this.boostSpeed = spec.boostSpeed;
    if (this.body) this.createCollider(spec);
    this.throttleSmooth = 0;
    this.driftAngle = 0;
    this.driftPoints = 0;
    this.driftComboMultiplier = 1;
  }

  /** The single dynamic body is only simulated while someone is driving */
  public setActive(active: boolean) {
    this.active = active;
    if (this.body) this.body.setEnabled(active);
  }

  public refillNitro(bonusDriftPoints: number = 0) {
    this.nitroFuel = 100;
    if (bonusDriftPoints > 0) {
      this.driftPoints += bonusDriftPoints;
      this.driftComboMultiplier = Math.max(1.5, Math.min(5.0, this.driftComboMultiplier + 0.5));
    }
  }

  /** Returns (and clears) the size of the last crash in m/s of lost speed */
  public consumeImpact(): number {
    const v = this.pendingImpact;
    this.pendingImpact = 0;
    return v;
  }

  public update(
    delta: number,
    throttleInput: number, // 1 = gas, -1 = brake/reverse, 0 = coast
    steerInput: number, // -1 = left, 1 = right
    handbrake: boolean,
    targetGroup: THREE.Group,
    boostInput: boolean = false
  ) {
    if (!this.physics.isReady || !this.body || !this.active) return;

    const dt = Math.min(delta, 0.05);
    const s = this.spec;

    // ---- read post-collision velocity ---------------------------------------------------
    const raw = this.body.linvel();
    let vx = Number.isFinite(raw.x) ? raw.x : 0;
    let vy = Number.isFinite(raw.y) ? raw.y : 0;
    let vz = Number.isFinite(raw.z) ? raw.z : 0;
    if (!Number.isFinite(this.currentYaw)) this.currentYaw = 0;

    // crash detection: how much horizontal speed did the world take away from us?
    const horiz = Math.hypot(vx, vz);
    const lost = this.expectedHorizSpeed - horiz;
    if (lost > 7) this.pendingImpact = Math.max(this.pendingImpact, lost);

    // ---- frame & current speeds ---------------------------------------------------------
    let fx = Math.sin(this.currentYaw);
    let fz = Math.cos(this.currentYaw);
    let vFwd = vx * fx + vz * fz;

    // ---- pedals -------------------------------------------------------------------------
    this.isBoosting = boostInput && throttleInput > 0 && vFwd > -1 && this.nitroFuel > 1.0;
    if (this.isBoosting) {
      this.nitroFuel = Math.max(0, this.nitroFuel - dt * 13.5);
    } else {
      const baseRegen = this.isDrifting ? 9.0 : 4.5;
      const regenRate = this.twinNitroUpgrade ? baseRegen * 1.5 : baseRegen;
      this.nitroFuel = Math.min(100, this.nitroFuel + dt * regenRate);
    }
    const boostCap = this.turboUpgrade ? s.boostSpeed * 1.12 : s.boostSpeed;
    const topSpeed = this.isBoosting ? boostCap : s.maxSpeed;

    // throttle pedal responds snappily without teleporting
    const wantThrottle = Math.max(0, throttleInput);
    const ramp = wantThrottle > this.throttleSmooth ? 12.5 : 10.0;
    this.throttleSmooth += (wantThrottle - this.throttleSmooth) * Math.min(1, ramp * dt);

    // ---- steering -----------------------------------------------------------------------
    const speedAbs = Math.abs(vFwd);
    // keep high-speed lane changes crisp while damping twitchiness
    const steerLimit = s.maxSteer / (1 + Math.pow(speedAbs / 46, 1.6));
    const targetSteer = -steerInput * steerLimit;
    const steerRate = steerInput !== 0 ? 9.5 : 12.0;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, steerRate * dt);

    // ---- drift state --------------------------------------------------------------------
    const lateralNow = vx * fz - vz * fx; // along "left" axis (cos yaw, -sin yaw) is vx*fz - vz*fx
    const slipDeg = (Math.atan2(Math.abs(lateralNow), Math.max(2.5, speedAbs)) * 180) / Math.PI;
    const startDrift = handbrake && speedAbs > 6.5 && Math.abs(steerInput) > 0.1;
    const keepDrift = this.isDrifting && (handbrake || slipDeg > 14) && speedAbs > 4.5;
    this.isDrifting = startDrift || keepDrift;

    // ---- yaw rate (bicycle model) -------------------------------------------------------
    const steerSpeed = speedAbs < 1.5 ? (throttleInput !== 0 ? 1.8 * Math.sign(throttleInput || 1) : vFwd) : vFwd;
    let yawRate = (steerSpeed * Math.tan(this.steerAngle)) / s.wheelbase;
    if (this.isDrifting) {
      // rear steps out: more rotation, capped so drifts stay controllable
      yawRate = THREE.MathUtils.clamp(yawRate * 1.55, -2.35, 2.35);
      const slipRad = Math.atan2(Math.abs(lateralNow), Math.max(2.5, speedAbs));
      const intoSlide = Math.sign(yawRate) === -Math.sign(lateralNow);
      if (intoSlide) {
        const over = (slipRad - 0.6) / 0.25;
        yawRate *= THREE.MathUtils.clamp(1 - over, 0, 1);
      }
    } else {
      const maxLat = s.grip * 2.45; // m/s^2 the tyres can hold
      const maxYaw = maxLat / Math.max(speedAbs, 1);
      yawRate = THREE.MathUtils.clamp(yawRate, -maxYaw, maxYaw);
    }
    this.currentYaw += yawRate * dt;

    // new frame after yawing
    fx = Math.sin(this.currentYaw);
    fz = Math.cos(this.currentYaw);
    const lx = fz; // left axis = (cos yaw, 0, -sin yaw)
    const lz = -fx;
    vFwd = vx * fx + vz * fz;
    let vLat = vx * lx + vz * lz;

    // ---- longitudinal -------------------------------------------------------------------
    const ratio = THREE.MathUtils.clamp(Math.max(0, vFwd) / topSpeed, 0, 1.2);
    const gearsF = s.gears;
    const gearPos = Math.min(gearsF - 0.001, ratio * gearsF);
    const gearIdx = Math.floor(gearPos);
    const gearFrac = gearPos - gearIdx;
    if (gearIdx > this.lastGearIdx && throttleInput > 0) this.shiftTimer = 0.06;
    this.lastGearIdx = gearIdx;
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    this.gear = gearIdx + 1;
    this.rpm = THREE.MathUtils.lerp(this.rpm, 0.28 + 0.62 * gearFrac + this.throttleSmooth * 0.1, Math.min(1, dt * 12));

    let accel = 0;
    if (throttleInput > 0) {
      if (vFwd < -1) {
        accel = s.brakeDecel * 1.15; // crisp braking out of reverse
      } else {
        const peak = this.isBoosting ? s.boostAccel : s.peakAccel;
        const curve = Math.max(0.18, 1 - Math.pow(ratio, 2.4));
        const shiftCut = this.shiftTimer > 0 ? 0.8 : 1;
        // crisp gearbox torque curve without stalling shifts
        const gearPull = 0.92 + 0.08 * (1 - gearFrac);
        accel = peak * curve * gearPull * shiftCut * this.throttleSmooth;
        if (vFwd > topSpeed) accel = -5; // smooth bleed back to top speed after boost
      }
    } else if (throttleInput < 0) {
      if (vFwd > 1) {
        accel = -s.brakeDecel * 1.15;
      } else {
        // responsive reverse acceleration
        const rr = Math.max(0, 1 - Math.abs(vFwd) / s.reverseMax);
        accel = -s.peakAccel * 0.72 * rr;
      }
    } else {
      // coasting: rolling resistance + engine braking + aero drag
      const resist = 1.2 + 0.0012 * vFwd * vFwd;
      accel = -Math.sign(vFwd) * Math.min(Math.abs(vFwd) / Math.max(dt, 1e-3), resist);
    }

    let newFwd = vFwd + accel * dt;
    // a brake must never flip the direction of travel
    if (throttleInput < 0 && vFwd > 0 && newFwd < 0) newFwd = 0;
    if (throttleInput > 0 && vFwd < 0 && newFwd > 0 && accel > 0 && vFwd < -1) newFwd = 0;

    if (handbrake) {
      // rear brakes lock: strong longitudinal decel, gentler while sliding with the wheel turned
      const hb = this.isDrifting ? 0.35 : 7.0;
      newFwd *= Math.max(0, 1 - hb * dt);
    }

    // ---- lateral grip -------------------------------------------------------------------
    const speedGrip = 1 - 0.22 * Math.min(1, speedAbs / s.maxSpeed);
    const gripNow = (this.isDrifting || handbrake ? s.driftGrip : s.grip) * speedGrip;
    // friction is a force, not a spring: cap how much sideways speed the tyres can remove per frame
    const maxLatDecel = this.isDrifting || handbrake ? s.driftGrip * 3.6 : s.grip * 3.0;
    const latCap = maxLatDecel * dt;
    const latDecay = THREE.MathUtils.clamp(vLat * (1 - Math.exp(-gripNow * dt)), -latCap, latCap);
    vLat -= latDecay;

    // ---- drift scoring ------------------------------------------------------------------
    if (this.isDrifting) {
      this.driftTimer += dt;
      const slip = (Math.atan2(Math.abs(vLat), Math.max(2.5, Math.abs(newFwd))) * 180) / Math.PI;
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, Math.min(55, slip * 1.3), Math.min(1, dt * 8));
      if (this.driftAngle > 8) {
        const pts = Math.round(this.driftAngle * Math.abs(newFwd) * dt * 2.8 * this.driftComboMultiplier);
        this.driftPoints += pts;
        this.driftSessionPoints += pts;
        this.driftComboMultiplier = Math.min(5.0, 1.0 + this.driftTimer * 0.55);
      }
    } else {
      if (this.driftSessionPoints >= 100) {
        this.pendingDriftBank += this.driftSessionPoints;
      }
      this.driftSessionPoints = 0;
      this.driftTimer = 0;
      this.driftComboMultiplier = 1.0;
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, 0, Math.min(1, dt * 10));
    }

    // ---- write back ---------------------------------------------------------------------
    let nvx = fx * newFwd + lx * vLat;
    let nvz = fz * newFwd + lz * vLat;
    if (!Number.isFinite(nvx) || !Number.isFinite(nvz)) {
      nvx = 0;
      nvz = 0;
      newFwd = 0;
    }
    vy = THREE.MathUtils.clamp(vy, -25, 25);
    this.body.setLinvel({ x: nvx, y: vy, z: nvz }, true);
    this.body.setRotation(
      new this.physics.RAPIER.Quaternion(0, Math.sin(this.currentYaw / 2), 0, Math.cos(this.currentYaw / 2)),
      true
    );
    this.expectedHorizSpeed = Math.hypot(nvx, nvz);
    this.speed = newFwd;

    // ---- sync mesh ----------------------------------------------------------------------
    const pos = this.body.translation();
    if (Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
      targetGroup.position.set(pos.x, Math.max(0, pos.y - this.halfY - 0.02), pos.z);
    }
    targetGroup.rotation.y = this.currentYaw;

    // body roll into corners (centrifugal) + slight pitch under accel/brake
    const rollTarget = THREE.MathUtils.clamp(-yawRate * vFwd * 0.012, -0.12, 0.12);
    targetGroup.rotation.z += (rollTarget - targetGroup.rotation.z) * Math.min(1, dt * 8);
    const pitchTarget = THREE.MathUtils.clamp(-accel * 0.0035, -0.05, 0.05);
    targetGroup.rotation.x += (pitchTarget - targetGroup.rotation.x) * Math.min(1, dt * 6);
  }

  public setPosition(x: number, y: number, z: number, yaw: number = 0) {
    if (!this.body) return;
    this.body.setTranslation({ x, y: y + this.halfY + 0.02, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.currentYaw = yaw;
    this.body.setRotation(new this.physics.RAPIER.Quaternion(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)), true);
    this.speed = 0;
    this.throttleSmooth = 0;
    this.expectedHorizSpeed = 0;
    this.pendingImpact = 0;
    this.shiftTimer = 0;
    this.lastGearIdx = 0;
  }

  public launchVertical(upSpeed: number, boostFwd: number = 0) {
    if (!this.body) return;
    const lv = this.body.linvel();
    const fx = Math.sin(this.currentYaw);
    const fz = Math.cos(this.currentYaw);
    this.body.setLinvel({ x: lv.x + fx * boostFwd, y: Math.max(lv.y, upSpeed), z: lv.z + fz * boostFwd }, true);
  }

  public destroy() {
    if (this.body) {
      this.physics.removeRigidBody(this.body);
    }
  }
}
