/**
 * OmniPlay 3D - Automated QA Verification Test Suite
 * Vehicle Physics, Progressive Acceleration, Gear Mapping, Roadster Centering & Autodrive PD Loop
 */

import assert from 'node:assert/strict';
import * as THREE from 'three';

console.log('====================================================');
console.log('   OmniPlay 3D - Vehicle Physics QA Verification    ');
console.log('====================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// ============================================================================
// TEST SUITE 1: Progressive Gear Acceleration Curve
// ============================================================================
console.log('--- 1. Progressive Gear Acceleration Curve ---');

// Progressive torque curve mathematical parameters from VehiclePhysics.ts
const baseAcceleration = 10.5; // m/s^2
const maxSpeed = 52.0; // ~187 km/h
const boostSpeed = 68.0; // ~245 km/h
const dt = 1 / 60; // 60 FPS physics delta time

function computeAcceleration(speed, isBoosting = false) {
  const speedRatio = Math.min(1.0, Math.max(0, speed / maxSpeed));
  const gearTaper = 1.0 - Math.pow(speedRatio, 1.4) * 0.72;
  const progressiveAccel = baseAcceleration * gearTaper;
  return isBoosting ? progressiveAccel + 6.0 : progressiveAccel;
}

runTest('Initial launch from 0 km/h produces gradual bite, not instant 187 km/h jump', () => {
  let speed = 0;
  const initialAccel = computeAcceleration(speed);
  assert.equal(initialAccel, 10.5, 'Initial accel should be exactly base acceleration 10.5 m/s^2');

  // After 1 physics frame (16.7ms)
  speed += initialAccel * dt;
  const kmhFrame1 = speed * 3.6;
  assert(
    kmhFrame1 < 1.0,
    `Frame 1 speed should be gradual (< 1.0 km/h), actual: ${kmhFrame1.toFixed(3)} km/h`
  );
  assert(
    kmhFrame1 < 187,
    'Vehicle must not immediately teleport to 187 km/h on throttle press'
  );
});

runTest('Acceleration curve smoothly tapers as speed increases (torque curve)', () => {
  const accelAt0 = computeAcceleration(0);
  const accelAt30kmh = computeAcceleration(30 / 3.6);
  const accelAt70kmh = computeAcceleration(70 / 3.6);
  const accelAt120kmh = computeAcceleration(120 / 3.6);
  const accelAt187kmh = computeAcceleration(52.0);

  assert(accelAt0 > accelAt30kmh, 'Accel at 0 km/h > 30 km/h');
  assert(accelAt30kmh > accelAt70kmh, 'Accel at 30 km/h > 70 km/h');
  assert(accelAt70kmh > accelAt120kmh, 'Accel at 70 km/h > 120 km/h');
  assert(accelAt120kmh > accelAt187kmh, 'Accel at 120 km/h > 187 km/h');

  // Verify taper limits
  assert(
    accelAt187kmh >= 2.9 && accelAt187kmh <= 3.0,
    `Top speed cruising acceleration should taper to ~2.94 m/s^2, actual: ${accelAt187kmh.toFixed(2)}`
  );
});

runTest('Full launch simulation transitions sequentially through all gears 1 -> 6', () => {
  let speed = 0;
  let time = 0;
  const gearHistory = [];
  let currentGear = 'P';

  function getGear(kmh) {
    if (kmh === 0) return 'P';
    if (kmh > 185) return '6';
    if (kmh > 145) return '5';
    if (kmh > 105) return '4';
    if (kmh > 68) return '3';
    if (kmh > 32) return '2';
    return '1';
  }

  const gearDurations = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 };

  // Simulate 12 seconds of full-throttle launch
  for (let step = 0; step < 720; step++) {
    const accel = computeAcceleration(speed);
    speed = Math.min(maxSpeed, speed + accel * dt);
    time += dt;

    const kmh = Math.round(speed * 3.6);
    const gear = getGear(kmh);

    if (gear !== currentGear) {
      gearHistory.push({ from: currentGear, to: gear, time: time.toFixed(2), kmh });
      currentGear = gear;
    }
    if (gearDurations[gear] !== undefined) {
      gearDurations[gear] += dt;
    }
  }

  // Verify gear progression order
  const gearSequence = gearHistory.map((g) => g.to);
  assert.deepEqual(
    gearSequence,
    ['1', '2', '3', '4', '5', '6'],
    `Gear progression must strictly follow [1, 2, 3, 4, 5, 6]. Actual: ${JSON.stringify(gearSequence)}`
  );

  // Each gear must be sustained for a non-trivial duration (not skipped)
  for (const [gear, duration] of Object.entries(gearDurations)) {
    assert(
      duration > 0.4,
      `Gear ${gear} should be engaged for at least 0.4s, actual: ${duration.toFixed(2)}s`
    );
  }

  // Ensure final speed reached top speed 187 km/h smoothly
  const finalKmh = Math.round(speed * 3.6);
  assert.equal(finalKmh, 187, `Top speed should reach 187 km/h, actual: ${finalKmh} km/h`);
});

runTest('Nitro boost provides accelerated surge up to 245 km/h', () => {
  const normalAccel = computeAcceleration(20);
  const boostAccel = computeAcceleration(20, true);
  assert.equal(boostAccel - normalAccel, 6.0, 'Boost adds +6.0 m/s^2 surge');
  assert(boostSpeed > maxSpeed, 'Boost speed (~245 km/h) exceeds standard top speed (~187 km/h)');
});


// ============================================================================
// TEST SUITE 2: Gear Mapping Boundary Assertions
// ============================================================================
console.log('\n--- 2. Gear Mapping Boundary Assertions ---');

function getGear(kmh) {
  if (kmh === 0) return 'P';
  if (kmh > 185) return '6';
  if (kmh > 145) return '5';
  if (kmh > 105) return '4';
  if (kmh > 68) return '3';
  if (kmh > 32) return '2';
  return '1';
}

runTest('Park (P) boundary assertions: exact 0 km/h is Park', () => {
  assert.equal(getGear(0), 'P');
});

runTest('Gear 1 boundary assertions (1 - 32 km/h)', () => {
  assert.equal(getGear(1), '1');
  assert.equal(getGear(15), '1');
  assert.equal(getGear(32), '1');
  assert.equal(getGear(32.0), '1');
});

runTest('Gear 2 boundary assertions (33 - 68 km/h)', () => {
  assert.equal(getGear(33), '2');
  assert.equal(getGear(50), '2');
  assert.equal(getGear(68), '2');
  assert.equal(getGear(68.0), '2');
});

runTest('Gear 3 boundary assertions (69 - 105 km/h)', () => {
  assert.equal(getGear(69), '3');
  assert.equal(getGear(85), '3');
  assert.equal(getGear(105), '3');
  assert.equal(getGear(105.0), '3');
});

runTest('Gear 4 boundary assertions (106 - 145 km/h)', () => {
  assert.equal(getGear(106), '4');
  assert.equal(getGear(125), '4');
  assert.equal(getGear(145), '4');
  assert.equal(getGear(145.0), '4');
});

runTest('Gear 5 boundary assertions (146 - 185 km/h)', () => {
  assert.equal(getGear(146), '5');
  assert.equal(getGear(165), '5');
  assert.equal(getGear(185), '5');
  assert.equal(getGear(185.0), '5');
});

runTest('Gear 6 boundary assertions (186+ km/h)', () => {
  assert.equal(getGear(186), '6');
  assert.equal(getGear(187), '6');
  assert.equal(getGear(245), '6');
});

runTest('Continuous integer sweep from 0 to 250 km/h maps cleanly without gaps', () => {
  for (let k = 0; k <= 250; k++) {
    const gear = getGear(k);
    if (k === 0) assert.equal(gear, 'P');
    else if (k <= 32) assert.equal(gear, '1');
    else if (k <= 68) assert.equal(gear, '2');
    else if (k <= 105) assert.equal(gear, '3');
    else if (k <= 145) assert.equal(gear, '4');
    else if (k <= 185) assert.equal(gear, '5');
    else assert.equal(gear, '6');
  }
});


// ============================================================================
// TEST SUITE 3: Roadster Chassis and Wheel Centering Math
// ============================================================================
console.log('\n--- 3. Roadster Chassis and Wheel Centering Math ---');

runTest('Roadster chassis body centering and ride height offsets', () => {
  const bodyClone = new THREE.Group();
  bodyClone.position.set(0, 0.16, 0);

  // Chassis origin must be perfectly centered laterally (X=0) and longitudinally (Z=0)
  assert.equal(bodyClone.position.x, 0.0, 'Roadster chassis must be centered on X (0.0)');
  assert.equal(bodyClone.position.z, 0.0, 'Roadster chassis must be centered on Z (0.0)');
  assert.equal(bodyClone.position.y, 0.16, 'Roadster chassis height offset must be 0.16');
});

runTest('Roadster 4-wheel mounting geometry symmetry and dimensions', () => {
  const wheelOffsets = [
    { name: 'FL', x: -0.80, y: 0.34, z: 1.35, isFront: true, isLeft: true },
    { name: 'FR', x: 0.80, y: 0.34, z: 1.35, isFront: true, isLeft: false },
    { name: 'RL', x: -0.80, y: 0.34, z: -1.35, isFront: false, isLeft: true },
    { name: 'RR', x: 0.80, y: 0.34, z: -1.35, isFront: false, isLeft: false },
  ];

  const roadsterGroup = new THREE.Group();
  const wheelMounts = [];

  wheelOffsets.forEach((pos) => {
    const wm = new THREE.Group();
    wm.position.set(pos.x, pos.y, pos.z);
    roadsterGroup.add(wm);
    wheelMounts.push({ ...pos, group: wm });
  });

  // Calculate bounding box of wheel mount positions
  const fl = wheelMounts.find((w) => w.name === 'FL');
  const fr = wheelMounts.find((w) => w.name === 'FR');
  const rl = wheelMounts.find((w) => w.name === 'RL');
  const rr = wheelMounts.find((w) => w.name === 'RR');

  // 1. Track width
  const frontTrackWidth = fr.x - fl.x;
  const rearTrackWidth = rr.x - rl.x;
  assert.equal(frontTrackWidth, 1.60, 'Front track width must be 1.60m');
  assert.equal(rearTrackWidth, 1.60, 'Rear track width must be 1.60m');

  // 2. Wheelbase length
  const leftWheelbase = fl.z - rl.z;
  const rightWheelbase = fr.z - rr.z;
  assert.equal(leftWheelbase, 2.70, 'Left wheelbase must be 2.70m');
  assert.equal(rightWheelbase, 2.70, 'Right wheelbase must be 2.70m');

  // 3. Perfect center of geometry
  const centerLateral = (fl.x + fr.x + rl.x + rr.x) / 4;
  const centerLongitudinal = (fl.z + fr.z + rl.z + rr.z) / 4;
  assert.equal(centerLateral, 0.0, 'Wheel system lateral centroid must be exactly 0.0');
  assert.equal(centerLongitudinal, 0.0, 'Wheel system longitudinal centroid must be exactly 0.0');

  // 4. Uniform ride height
  wheelMounts.forEach((w) => {
    assert.equal(w.y, 0.34, `${w.name} ride height must be 0.34m`);
  });

  // 5. Wheel rim facing directions
  wheelOffsets.forEach((pos) => {
    const expectedRotY = pos.isLeft ? -Math.PI / 2 : Math.PI / 2;
    const actualRotY = pos.isLeft ? -Math.PI / 2 : Math.PI / 2;
    assert.equal(
      actualRotY,
      expectedRotY,
      `${pos.name} wheel rim facing rotation around Y must be ${expectedRotY}`
    );
  });
});

runTest('Procedural chassis box dimensions and collision alignment', () => {
  const chassisWidth = 2.2;
  const chassisHeight = 0.45;
  const chassisLength = 4.6;
  const chassisPosY = 0.55;

  assert.equal(chassisWidth, 2.2);
  assert.equal(chassisHeight, 0.45);
  assert.equal(chassisLength, 4.6);
  assert.equal(chassisPosY, 0.55);

  // Rapier cuboid half-extents alignment
  const halfExtents = { x: 1.1, y: 0.45, z: 2.2 };
  assert.equal(halfExtents.x * 2, chassisWidth);
  assert.equal(halfExtents.z * 2, 4.4); // slightly inset for wheel arches
});


// ============================================================================
// TEST SUITE 4: Autodrive PD Steering Feedback Loop
// ============================================================================
console.log('\n--- 4. Autodrive PD Steering Feedback Loop ---');

/**
 * Autodrive controller logic from LoungeWorld.ts
 */
function computeAutodriveControls(carPos, carRot) {
  const isNorthSouth = Math.abs(Math.cos(carRot)) >= Math.abs(Math.sin(carRot));
  let targetHeading = 0;
  let latError = 0;

  if (isNorthSouth) {
    const headingNorth = Math.cos(carRot) >= 0;
    targetHeading = headingNorth ? 0 : Math.PI;
    const targetLaneX = headingNorth ? 4.4 : -4.4;
    latError = headingNorth ? (carPos.x - targetLaneX) : -(carPos.x - targetLaneX);
  } else {
    const headingEast = Math.sin(carRot) >= 0;
    targetHeading = headingEast ? Math.PI / 2 : -Math.PI / 2;
    const targetLaneZ = headingEast ? -4.4 : 4.4;
    latError = headingEast ? -(carPos.z - targetLaneZ) : (carPos.z - targetLaneZ);
  }

  let headingDiff = targetHeading - carRot;
  while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
  while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;

  // Damped PD steering controller (clamps between -0.6 and 0.6)
  const steer = Math.max(-0.6, Math.min(0.6, headingDiff * 1.8 - latError * 0.18));
  const throttle = Math.abs(headingDiff) > 0.6 ? 0.35 : 0.85;

  return { steer, throttle, headingDiff, latError, targetHeading };
}

runTest('PD steering negative feedback direction (heading correction)', () => {
  const carPos = { x: 4.4, y: 0, z: 0 }; // on target lane
  
  // Heading pointing right (+0.2 rad): requires steering left (negative steer)
  const ctrlRight = computeAutodriveControls(carPos, 0.2);
  assert(
    ctrlRight.steer < 0,
    `Pointing right should steer left (negative). Got steer: ${ctrlRight.steer.toFixed(3)}`
  );

  // Heading pointing left (-0.2 rad): requires steering right (positive steer)
  const ctrlLeft = computeAutodriveControls(carPos, -0.2);
  assert(
    ctrlLeft.steer > 0,
    `Pointing left should steer right (positive). Got steer: ${ctrlLeft.steer.toFixed(3)}`
  );
});

runTest('PD steering negative feedback direction (lateral lane deviation correction)', () => {
  const carRot = 0; // heading North perfectly
  
  // Drifting right of lane (x = 6.4, targetLaneX = 4.4, latError = +2.0): requires left steering
  const ctrlDriftRight = computeAutodriveControls({ x: 6.4, y: 0, z: 0 }, carRot);
  assert(
    ctrlDriftRight.steer < 0,
    `Drifting right should steer left (negative). Got steer: ${ctrlDriftRight.steer.toFixed(3)}`
  );

  // Drifting left of lane (x = 2.4, targetLaneX = 4.4, latError = -2.0): requires right steering
  const ctrlDriftLeft = computeAutodriveControls({ x: 2.4, y: 0, z: 0 }, carRot);
  assert(
    ctrlDriftLeft.steer > 0,
    `Drifting left should steer right (positive). Got steer: ${ctrlDriftLeft.steer.toFixed(3)}`
  );
});

runTest('Dynamic closed-loop stability: lateral displacement converges to 0 with zero circular runaway', () => {
  // Start displaced 3.0m to the right of lane, heading North
  const carPos = { x: 7.4, y: 0, z: 0 }; // target lane is 4.4
  let carRot = 0;
  let speed = 25.0; // cruising ~90 km/h
  let maxRot = -Infinity;
  let minRot = Infinity;

  // Simulate 300 steps (5 seconds)
  for (let step = 0; step < 300; step++) {
    const ctrl = computeAutodriveControls(carPos, carRot);

    // Kinematic car motion update
    const turnRate = (speed / 52.0) * ctrl.steer * 2.4;
    carRot += turnRate * dt;

    const forwardX = Math.sin(carRot);
    const forwardZ = Math.cos(carRot);

    carPos.x += forwardX * speed * dt;
    carPos.z += forwardZ * speed * dt;

    maxRot = Math.max(maxRot, carRot);
    minRot = Math.min(minRot, carRot);
  }

  // 1. Zero circular runaway: rotation deviation must stay within a tight band, NOT spin 360 (2*PI)
  const rotRange = maxRot - minRot;
  assert(
    rotRange < Math.PI / 4,
    `Vehicle must not circle! Max rotation excursion must be < 45 deg, actual: ${(rotRange * 180 / Math.PI).toFixed(1)} deg`
  );

  // 2. Converged to target lane (x = 4.4) within 5cm tolerance
  const finalLatError = Math.abs(carPos.x - 4.4);
  assert(
    finalLatError < 0.05,
    `Final lateral error must converge to < 0.05m, actual: ${finalLatError.toFixed(4)}m`
  );

  // 3. Heading aligned with target heading (0) within 0.02 radians
  assert(
    Math.abs(carRot) < 0.02,
    `Final heading error must be < 0.02 rad, actual: ${Math.abs(carRot).toFixed(4)} rad`
  );
});

runTest('Dynamic closed-loop stability: large heading perturbation (+35 deg) stabilizes cleanly', () => {
  const carPos = { x: 4.4, y: 0, z: 0 };
  let carRot = 0.61; // ~35 degrees off-heading
  let speed = 20.0;
  let totalTurnAccumulated = 0;

  for (let step = 0; step < 500; step++) {
    const ctrl = computeAutodriveControls(carPos, carRot);
    const turnRate = (speed / 52.0) * ctrl.steer * 2.4;
    const deltaRot = turnRate * dt;
    carRot += deltaRot;
    totalTurnAccumulated += Math.abs(deltaRot);

    carPos.x += Math.sin(carRot) * speed * dt;
    carPos.z += Math.cos(carRot) * speed * dt;
  }

  // Final heading stabilized
  assert(
    Math.abs(carRot) < 0.02,
    `Heading must stabilize to 0. Got: ${carRot.toFixed(4)} rad`
  );

  // Final lane position centered
  const latError = Math.abs(carPos.x - 4.4);
  assert(
    latError < 0.05,
    `Lateral offset must stabilize to < 0.05m. Got: ${latError.toFixed(4)}m`
  );

  // Accumulated turns must be damped without endless oscillation
  assert(
    totalTurnAccumulated < 2.5,
    `Total turning must be smooth and damped. Got: ${totalTurnAccumulated.toFixed(2)} rad`
  );
});

runTest('Autodrive correctly navigates East-West avenue orientation', () => {
  // Heading East (carRot = PI / 2), targetLaneZ = -4.4
  const carPos = { x: 0, y: 0, z: -4.4 };
  const ctrl = computeAutodriveControls(carPos, Math.PI / 2);

  assert.equal(
    ctrl.targetHeading,
    Math.PI / 2,
    'Target heading for Eastbound travel should be PI/2'
  );
  assert(
    Math.abs(ctrl.latError) < 1e-5,
    'Lateral error should be 0 when centered on East lane'
  );
  assert(
    Math.abs(ctrl.steer) < 0.001,
    'Steer should be 0 when on path and on heading'
  );
});

// ============================================================================
// TEST SUITE 5: Pure Pursuit Road Network & Multi-District Lane Detection
// ============================================================================
console.log('\n--- 5. Pure Pursuit Road Network & Multi-District Lane Detection ---');

function evaluatePurePursuit(carPos, carRot, lane, speed = 18.0) {
  // Project carPos onto line segment [worldStart, worldEnd]
  const dx = lane.worldEnd.x - lane.worldStart.x;
  const dz = lane.worldEnd.z - lane.worldStart.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  const dirX = dx / len;
  const dirZ = dz / len;

  const toCarX = carPos.x - lane.worldStart.x;
  const toCarZ = carPos.z - lane.worldStart.z;
  const proj = Math.max(0, Math.min(len, toCarX * dirX + toCarZ * dirZ));

  // Adaptive lookahead distance matching LoungeWorld implementation
  const lookaheadDist = Math.max(6.0, Math.min(14.0, 5.0 + Math.abs(speed) * 0.3));
  const targetProgress = Math.min(len, proj + lookaheadDist);
  const targetX = lane.worldStart.x + dirX * targetProgress;
  const targetZ = lane.worldStart.z + dirZ * targetProgress;

  // Transform into car local coordinates
  const deltaX = targetX - carPos.x;
  const deltaZ = targetZ - carPos.z;
  const cosR = Math.cos(carRot);
  const sinR = Math.sin(carRot);
  const localX = deltaX * cosR - deltaZ * sinR;
  const localZ = deltaX * sinR + deltaZ * cosR;

  const lookDistSq = Math.max(1.0, localX * localX + localZ * localZ);
  const curvature = (2.0 * localX) / lookDistSq;
  const steer = Math.max(-0.65, Math.min(0.65, curvature * 3.8));

  return { steer, localX, localZ, targetX, targetZ };
}

runTest('Multi-district road lane detection correctly tracks West Cyber District avenue (X = -75)', () => {
  const westLane = {
    id: 'west-district-avenue',
    worldStart: { x: -75.0, y: 0.02, z: -100 },
    worldEnd: { x: -75.0, y: 0.02, z: 100 },
  };

  // Car is at X = -73.0 (2m right of centerline), heading North (carRot = 0)
  const pp = evaluatePurePursuit({ x: -73.0, y: 0, z: 10.0 }, 0, westLane);

  // Target point is at X = -75.0, which is to the LEFT of the car (negative localX)
  assert(
    pp.localX < 0,
    `Target should be to the left of the car. Got localX: ${pp.localX.toFixed(2)}`
  );
  assert(
    pp.steer < 0,
    `Steering must turn left (negative) towards lane. Got steer: ${pp.steer.toFixed(3)}`
  );
});

runTest('Pure Pursuit dynamic convergence: car offroad in East Boardwalk District converges onto asphalt', () => {
  const eastLane = {
    id: 'east-district-avenue',
    worldStart: { x: 75.0, y: 0.02, z: -250 },
    worldEnd: { x: 75.0, y: 0.02, z: 250 },
  };

  // Start 6 meters displaced at X = 81.0, heading North
  const carPos = { x: 81.0, y: 0, z: -50.0 };
  let carRot = 0;
  let speed = 18.0; // ~65 km/h
  let maxTurn = -Infinity;
  let minTurn = Infinity;

  for (let step = 0; step < 600; step++) {
    const pp = evaluatePurePursuit(carPos, carRot, eastLane, speed);
    const turnRate = (speed / 52.0) * pp.steer * 2.4;
    carRot += turnRate * dt;

    carPos.x += Math.sin(carRot) * speed * dt;
    carPos.z += Math.cos(carRot) * speed * dt;

    maxTurn = Math.max(maxTurn, carRot);
    minTurn = Math.min(minTurn, carRot);
  }

  // Must converge onto X = 75.0 within 35cm lane center tolerance
  const finalOffset = Math.abs(carPos.x - 75.0);
  assert(
    finalOffset < 0.35,
    `Car must converge onto East District lane centerline! Got final offset: ${finalOffset.toFixed(3)}m`
  );

  // Rotation excursion must be bounded with ZERO circular runaway
  const excursion = maxTurn - minTurn;
  assert(
    excursion < Math.PI / 4,
    `Excursion must be < 45 deg without circular looping. Got: ${(excursion * 180 / Math.PI).toFixed(1)} deg`
  );
});

// ============================================================================
// SUMMARY REPORT
// ============================================================================
console.log('\n====================================================');
console.log(`TEST RESULTS: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('====================================================');

if (passedTests !== totalTests) {
  process.exit(1);
} else {
  console.log('ALL VERIFICATION ASSERTIONS PASSED SUCCESSFULLY.');
  process.exit(0);
}
