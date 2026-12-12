import * as THREE from 'three';
import type { WorldRoadLane } from './traffic/TrafficVehicle';

/**
 * Grand Ring Boulevard: a circular 4-lane road around downtown so the city is not only a
 * straight grid. Centred on the downtown intersection (avenue x = 40 / street z = 40).
 * It is permanent (not streamed), flat (no collider needed) and exposes two loops of
 * lanes (clockwise + counter-clockwise) for autodrive and AI rivals.
 */
export const RING = { cx: 40, cz: 40, radius: 260, halfWidth: 9, laneOffset: 4.4, segments: 128 };

/** True when a world point is on (or too close to) the ring, used to keep buildings off it. */
export function isNearRing(x: number, z: number, margin = 14): boolean {
  const d = Math.hypot(x - RING.cx, z - RING.cz);
  return Math.abs(d - RING.radius) < RING.halfWidth + margin;
}

export function buildRingRoad(): THREE.Group {
  const g = new THREE.Group();
  const { radius: R, halfWidth: W, segments: N } = RING;
  const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(RING.cx, y, RING.cz);
    m.receiveShadow = true;
    g.add(m);
  };
  // Slightly above grid roads (0.02) so crossings do not z-fight.
  flat(new THREE.RingGeometry(R - W - 2, R + W + 2, N, 1), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 }), 0.024);
  flat(new THREE.RingGeometry(R - W, R + W, N, 1), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75, metalness: 0.15 }), 0.03);
  const yellow = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  flat(new THREE.RingGeometry(R - 0.34, R - 0.16, N, 1), yellow, 0.04);
  flat(new THREE.RingGeometry(R + 0.16, R + 0.34, N, 1), yellow, 0.04);
  // Edge lines
  const white = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  flat(new THREE.RingGeometry(R - W + 0.3, R - W + 0.5, N, 1), white, 0.04);
  flat(new THREE.RingGeometry(R + W - 0.5, R + W - 0.3, N, 1), white, 0.04);
  return g;
}

let cachedLanes: WorldRoadLane[] | null = null;

/** Chained straight segments around the circle, two directions (drive on the right). */
export function getRingLanes(): WorldRoadLane[] {
  if (cachedLanes) return cachedLanes;
  const lanes: WorldRoadLane[] = [];
  const N = RING.segments;
  const loop = (r: number, ccw: boolean, tag: string) => {
    for (let i = 0; i < N; i++) {
      const a0 = ((ccw ? i : N - i) / N) * Math.PI * 2;
      const a1 = ((ccw ? i + 1 : N - i - 1) / N) * Math.PI * 2;
      const s = new THREE.Vector3(RING.cx + Math.cos(a0) * r, 0.02, RING.cz + Math.sin(a0) * r);
      const e = new THREE.Vector3(RING.cx + Math.cos(a1) * r, 0.02, RING.cz + Math.sin(a1) * r);
      const len = s.distanceTo(e);
      lanes.push({ id: `ring-${tag}-${i}`, worldStart: s, worldEnd: e, direction: e.clone().sub(s).normalize(), speedLimit: 55, length: len });
    }
  };
  loop(RING.radius + RING.laneOffset, true, 'ccw');
  loop(RING.radius - RING.laneOffset, false, 'cw');
  cachedLanes = lanes;
  return lanes;
}
