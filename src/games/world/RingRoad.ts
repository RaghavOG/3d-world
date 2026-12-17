import * as THREE from 'three';
import type { WorldRoadLane } from './traffic/TrafficVehicle';

/**
 * Grand Ring Boulevard: a circular 4-lane road around downtown with 4 sculpted
 * Roundabout Plazas where it meets the main North-South (x = 40) and East-West (z = 40)
 * boulevards, plus curved entry/exit ramp lanes for traffic and Autodrive [C].
 */
export const RING = { cx: 40, cz: 40, radius: 260, halfWidth: 9, laneOffset: 4.4, segments: 128 };

export const RING_ROUNDABOUTS: ReadonlyArray<{ id: string; label: string; x: number; z: number }> = [
  { id: 'north-roundabout', label: 'North Ring Plaza', x: RING.cx, z: RING.cz - RING.radius },
  { id: 'south-roundabout', label: 'South Ring Plaza', x: RING.cx, z: RING.cz + RING.radius },
  { id: 'east-roundabout', label: 'East Ring Plaza', x: RING.cx + RING.radius, z: RING.cz },
  { id: 'west-roundabout', label: 'West Ring Plaza', x: RING.cx - RING.radius, z: RING.cz },
];

/** True when a world point is on (or too close to) the ring, used to keep buildings off it. */
export function isNearRing(x: number, z: number, margin = 14): boolean {
  const d = Math.hypot(x - RING.cx, z - RING.cz);
  return Math.abs(d - RING.radius) < RING.halfWidth + margin;
}

export function buildRingRoad(): THREE.Group {
  const g = new THREE.Group();
  const { radius: R, halfWidth: W, segments: N } = RING;
  const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, x = RING.cx, z = RING.cz) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    g.add(m);
  };
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75, metalness: 0.15 });
  const yellow = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const white = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const cyanNeon = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

  // Slightly above grid roads (0.02) so crossings do not z-fight.
  flat(new THREE.RingGeometry(R - W - 2, R + W + 2, N, 1), sidewalkMat, 0.024);
  flat(new THREE.RingGeometry(R - W, R + W, N, 1), asphaltMat, 0.03);
  flat(new THREE.RingGeometry(R - 0.34, R - 0.16, N, 1), yellow, 0.04);
  flat(new THREE.RingGeometry(R + 0.16, R + 0.34, N, 1), yellow, 0.04);
  flat(new THREE.RingGeometry(R - W + 0.3, R - W + 0.5, N, 1), white, 0.04);
  flat(new THREE.RingGeometry(R + W - 0.5, R + W - 0.3, N, 1), white, 0.04);

  // 4 Sculpted Cardinal Roundabout Plazas connecting Grand Ring to Main Avenues (x=40, z=40)
  const islandMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.85 });
  const monumentMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.6,
    roughness: 0.25,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  for (const rb of RING_ROUNDABOUTS) {
    // Roundabout asphalt apron cleanly joining avenues & ring
    flat(new THREE.CircleGeometry(21.5, 40), asphaltMat, 0.034, rb.x, rb.z);
    flat(new THREE.RingGeometry(20.9, 21.4, 40), white, 0.042, rb.x, rb.z);
    flat(new THREE.RingGeometry(15.2, 15.6, 40), yellow, 0.042, rb.x, rb.z);

    // Central raised landscaped roundabout island + glowing beacon pylon
    const curb = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 0.32, 32), sidewalkMat);
    curb.position.set(rb.x, 0.16, rb.z);
    curb.receiveShadow = true;
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 0.38, 32), islandMat);
    turf.position.set(rb.x, 0.19, rb.z);
    const ringTrim = new THREE.Mesh(new THREE.RingGeometry(8.8, 9.25, 32), cyanNeon);
    ringTrim.rotation.x = -Math.PI / 2;
    ringTrim.position.set(rb.x, 0.045, rb.z);

    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.3, 6.2, 8), monumentMat);
    obelisk.position.set(rb.x, 3.3, rb.z);
    obelisk.castShadow = true;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 10, 24), cyanNeon);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(rb.x, 5.9, rb.z);

    g.add(curb, turf, ringTrim, obelisk, halo);
  }

  return g;
}

let cachedLanes: WorldRoadLane[] | null = null;

/** Chained straight segments around the circle + curved entry/exit ramp lanes at cardinal roundabouts. */
export function getRingLanes(): WorldRoadLane[] {
  if (cachedLanes) return cachedLanes;
  const lanes: WorldRoadLane[] = [];
  const N = RING.segments;
  const pushSeg = (id: string, sx: number, sz: number, ex: number, ez: number, speedLimit = 55) => {
    const s = new THREE.Vector3(sx, 0.02, sz);
    const e = new THREE.Vector3(ex, 0.02, ez);
    const len = s.distanceTo(e);
    if (len > 0.2) {
      lanes.push({ id, worldStart: s, worldEnd: e, direction: e.clone().sub(s).normalize(), speedLimit, length: len });
    }
  };

  const loop = (r: number, ccw: boolean, tag: string) => {
    for (let i = 0; i < N; i++) {
      const a0 = ((ccw ? i : N - i) / N) * Math.PI * 2;
      const a1 = ((ccw ? i + 1 : N - i - 1) / N) * Math.PI * 2;
      pushSeg(
        `ring-${tag}-${i}`,
        RING.cx + Math.cos(a0) * r,
        RING.cz + Math.sin(a0) * r,
        RING.cx + Math.cos(a1) * r,
        RING.cz + Math.sin(a1) * r,
        55
      );
    }
  };
  loop(RING.radius + RING.laneOffset, true, 'ccw');
  loop(RING.radius - RING.laneOffset, false, 'cw');

  // Curved entry/exit ramps linking North-South (x=40) and East-West (z=40) avenues into Ring loops
  // North roundabout (40, -220): N-S lanes cross z=-220
  pushSeg('ramp-n-enter-cw', 44.4, -200, 56, -218, 35);
  pushSeg('ramp-n-exit-s', 24, -220, 35.6, -200, 35);
  // South roundabout (40, 300)
  pushSeg('ramp-s-enter-cw', 35.6, 280, 24, 298, 35);
  pushSeg('ramp-s-exit-n', 56, 300, 44.4, 280, 35);
  // East roundabout (300, 40)
  pushSeg('ramp-e-enter-cw', 280, 35.6, 298, 24, 35);
  pushSeg('ramp-e-exit-w', 300, 56, 280, 44.4, 35);
  // West roundabout (-220, 40)
  pushSeg('ramp-w-enter-cw', -200, 44.4, -218, 56, 35);
  pushSeg('ramp-w-exit-e', -220, 24, -200, 35.6, 35);

  cachedLanes = lanes;
  return lanes;
}
