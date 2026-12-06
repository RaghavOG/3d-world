/**
 * IRAYA 3D - Autodrive, Vehicle Steering & Mobile Controls Test Suite
 * Tests Pure Pursuit sign conventions, closed-loop convergence, manual overrides,
 * and mobile pedal/joystick priority rules.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Mirrors VehiclePhysics.ts yaw integration:
 *   targetSteer = -steerInput * steerLimit
 *   yawRate = (speed * tan(steerAngle)) / wheelbase
 *   currentYaw += yawRate * dt
 *   forward = (sin(yaw), 0, cos(yaw))
 */
function stepBicycleModel(state, throttleInput, steerInput, dt = 1 / 60) {
  const wheelbase = 2.9;
  const maxSteer = 0.6;
  const steerLimit = maxSteer / (1 + Math.pow(Math.abs(state.speed) / 32, 2));
  const targetSteer = -steerInput * steerLimit;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, 7.5 * dt);

  const accel = throttleInput > 0 ? 8.0 * throttleInput : throttleInput < 0 ? -12.0 : -0.5;
  state.speed = Math.max(0, Math.min(25, state.speed + accel * dt));

  const steerSpeed = Math.abs(state.speed) < 1.5 ? 1.5 : state.speed;
  const yawRate = (steerSpeed * Math.tan(state.steerAngle)) / wheelbase;
  state.yaw += yawRate * dt;

  state.x += Math.sin(state.yaw) * state.speed * dt;
  state.z += Math.cos(state.yaw) * state.speed * dt;
}

/**
 * Mirrors LoungeWorld.ts calculateAutodriveControls() Pure Pursuit math
 */
function computePurePursuitSteer(carPos, carYaw, targetPoint) {
  const deltaX = targetPoint.x - carPos.x;
  const deltaZ = targetPoint.z - carPos.z;
  const cosR = Math.cos(carYaw);
  const sinR = Math.sin(carYaw);

  const localX = deltaX * cosR - deltaZ * sinR;
  const localZ = deltaX * sinR + deltaZ * cosR;
  const lookDistSq = Math.max(1.0, localX * localX + localZ * localZ);
  const curvature = (2.0 * localX) / lookDistSq;

  if (localZ < 0) {
    return localX >= 0 ? -0.85 : 0.85;
  }
  return Math.max(-0.85, Math.min(0.85, -curvature * 3.8));
}

/**
 * Mirrors LoungeWorld.ts updateDriving() input blending
 */
function resolveDrivingInputs({ keys, virtualJoystick, isAutodrive, autoControls }) {
  let manualThrottle = 0;
  if (keys.forward) {
    manualThrottle = 1;
  } else if (keys.backward) {
    manualThrottle = -1;
  } else if (virtualJoystick.y < -0.45) {
    manualThrottle = 1;
  } else if (virtualJoystick.y > 0.45) {
    manualThrottle = -1;
  }

  let manualSteer = 0;
  if (keys.left) {
    manualSteer = -1;
  } else if (keys.right) {
    manualSteer = 1;
  } else if (Math.abs(virtualJoystick.x) > 0.12) {
    manualSteer = Math.max(-1, Math.min(1, virtualJoystick.x));
  }

  let throttle = manualThrottle;
  let steer = manualSteer;
  let clearedLane = false;

  if (isAutodrive) {
    throttle = manualThrottle !== 0 ? manualThrottle : autoControls.throttle;
    if (manualSteer !== 0) {
      steer = manualSteer;
      clearedLane = true;
    } else {
      steer = autoControls.steer;
    }
  }

  return { throttle, steer, clearedLane };
}

describe('Autodrive Pure Pursuit & Steering Sign Convention', () => {
  it('steers LEFT (negative steerInput, increasing yaw) when target is to the left (+X when facing +Z)', () => {
    const steer = computePurePursuitSteer({ x: 0, z: 0 }, 0, { x: 4, z: 10 });
    assert.ok(steer < 0, `Expected negative steer for left target, got ${steer}`);

    const car = { x: 0, z: 0, yaw: 0, speed: 12, steerAngle: 0 };
    stepBicycleModel(car, 0.85, steer);
    assert.ok(car.yaw > 0, `Expected yaw to increase (turn left toward +X), got ${car.yaw}`);
  });

  it('steers RIGHT (positive steerInput, decreasing yaw) when target is to the right (-X when facing +Z)', () => {
    const steer = computePurePursuitSteer({ x: 0, z: 0 }, 0, { x: -4, z: 10 });
    assert.ok(steer > 0, `Expected positive steer for right target, got ${steer}`);

    const car = { x: 0, z: 0, yaw: 0, speed: 12, steerAngle: 0 };
    stepBicycleModel(car, 0.85, steer);
    assert.ok(car.yaw < 0, `Expected yaw to decrease (turn right toward -X), got ${car.yaw}`);
  });

  it('turns sharply toward target when target is behind the car (localZ < 0)', () => {
    const steerLeftBehind = computePurePursuitSteer({ x: 0, z: 0 }, 0, { x: 2, z: -8 });
    assert.equal(steerLeftBehind, -0.85);

    const steerRightBehind = computePurePursuitSteer({ x: 0, z: 0 }, 0, { x: -2, z: -8 });
    assert.equal(steerRightBehind, 0.85);
  });

  it('converges onto a +Z highway lane from lateral + heading offset without circular runaway', () => {
    const car = { x: 10.4, z: 0, yaw: -0.35, speed: 10, steerAngle: 0 };
    const laneX = 4.4;

    for (let i = 0; i < 360; i++) {
      const lookahead = Math.max(7, Math.min(16, 5 + car.speed * 0.35));
      const target = { x: laneX, z: car.z + lookahead };
      const steer = computePurePursuitSteer(car, car.yaw, target);
      stepBicycleModel(car, 0.85, steer);
    }

    assert.ok(
      Math.abs(car.x - laneX) < 0.75,
      `Car should converge to lane X=${laneX}, ended at X=${car.x.toFixed(2)}`
    );
    assert.ok(car.z > 80, `Car should travel forward along highway, ended at Z=${car.z.toFixed(2)}`);
    assert.ok(
      Math.abs(car.yaw) < 0.15,
      `Car yaw should align with +Z (0 rad), ended at ${car.yaw.toFixed(3)}`
    );
  });
});

describe('Autodrive Manual Override & Mobile Controls', () => {
  const emptyKeys = { forward: false, backward: false, left: false, right: false };

  it('allows user to steer left/right while autodrive is active and clears cached lane', () => {
    const res = resolveDrivingInputs({
      keys: { ...emptyKeys, left: true },
      virtualJoystick: { x: 0, y: 0 },
      isAutodrive: true,
      autoControls: { throttle: 0.85, steer: 0.25 },
    });

    assert.equal(res.steer, -1);
    assert.equal(res.throttle, 0.85);
    assert.equal(res.clearedLane, true);
  });

  it('allows user to brake/reverse manually while autodrive is active', () => {
    const res = resolveDrivingInputs({
      keys: { ...emptyKeys, backward: true },
      virtualJoystick: { x: 0, y: 0 },
      isAutodrive: true,
      autoControls: { throttle: 0.85, steer: 0.1 },
    });

    assert.equal(res.throttle, -1);
    assert.equal(res.steer, 0.1);
    assert.equal(res.clearedLane, false);
  });

  it('gives GAS pedal priority over slight downward thumb drift on mobile joystick', () => {
    const res = resolveDrivingInputs({
      keys: { ...emptyKeys, forward: true },
      virtualJoystick: { x: 0.5, y: 0.35 },
      isAutodrive: false,
      autoControls: { throttle: 0, steer: 0 },
    });

    assert.equal(res.throttle, 1, 'GAS pedal must not be overridden by joystick Y drift');
    assert.equal(res.steer, 0.5, 'Analog joystick X should steer proportionally');
  });

  it('applies 0.12 deadzone and proportional analog steering for mobile joystick', () => {
    const insideDeadzone = resolveDrivingInputs({
      keys: emptyKeys,
      virtualJoystick: { x: 0.1, y: -0.2 },
      isAutodrive: false,
      autoControls: { throttle: 0, steer: 0 },
    });
    assert.equal(insideDeadzone.steer, 0);
    assert.equal(insideDeadzone.throttle, 0);

    const analogTurn = resolveDrivingInputs({
      keys: emptyKeys,
      virtualJoystick: { x: -0.65, y: 0 },
      isAutodrive: false,
      autoControls: { throttle: 0, steer: 0 },
    });
    assert.equal(analogTurn.steer, -0.65);
  });

  it('computes accurate CSS map heading angle (-playerYaw) for both walking and driving', () => {
    const getMapCssDeg = (isDriving, carRotY, walkYaw) => {
      const mapYaw = isDriving ? carRotY - Math.PI : walkYaw;
      return ((-mapYaw * 180) / Math.PI + 360) % 360;
    };

    // Walking facing North (-Z): walkYaw = 0 => 0 deg (UP)
    assert.equal(Math.round(getMapCssDeg(false, 0, 0)), 0);
    // Driving facing South (+Z): carRotY = 0 => 180 deg (DOWN)
    assert.equal(Math.round(getMapCssDeg(true, 0, 0)), 180);
    // Driving facing East (+X): carRotY = +PI/2 => 90 deg (RIGHT)
    assert.equal(Math.round(getMapCssDeg(true, Math.PI / 2, 0)), 90);
    // Driving facing North (-Z): carRotY = PI => 0 deg (UP)
    assert.equal(Math.round(getMapCssDeg(true, Math.PI, 0)), 0);
  });
});
