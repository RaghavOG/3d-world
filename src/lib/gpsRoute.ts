export const ROAD_AXES = [-280, -120, 40, 200, 360] as const;

export interface GpsPoint {
  x: number;
  z: number;
}

function nearestAxis(val: number): number {
  let best: number = ROAD_AXES[0];
  let bestDist = Infinity;
  for (const ax of ROAD_AXES) {
    const d = Math.abs(val - ax);
    if (d < bestDist) {
      bestDist = d;
      best = ax;
    }
  }
  return best;
}

/**
 * Computes a clean Manhattan street-grid route from `from` to `to` along IRAYA's
 * major avenues (-280, -120, 40, 200, 360), choosing whichever orthogonal L-path is shorter.
 */
export function computeGridGpsRoute(from: GpsPoint, to: GpsPoint): GpsPoint[] {
  const direct = Math.hypot(to.x - from.x, to.z - from.z);
  if (direct < 24) return [from, to];

  const axX1 = nearestAxis(from.x);
  const axZ1 = nearestAxis(from.z);
  const axX2 = nearestAxis(to.x);
  const axZ2 = nearestAxis(to.z);

  const pathLength = (pts: GpsPoint[]) => {
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    return total;
  };

  // Option A: step onto nearest N-S avenue first, then E-W cross street
  const optA: GpsPoint[] = [
    from,
    { x: axX1, z: from.z },
    { x: axX1, z: axZ2 },
    { x: axX2, z: axZ2 },
    to,
  ];
  // Option B: step onto nearest E-W street first, then N-S avenue
  const optB: GpsPoint[] = [
    from,
    { x: from.x, z: axZ1 },
    { x: axX2, z: axZ1 },
    { x: axX2, z: axZ2 },
    to,
  ];

  const raw = pathLength(optA) <= pathLength(optB) ? optA : optB;
  const deduped: GpsPoint[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const prev = deduped[deduped.length - 1];
    if (Math.hypot(raw[i].x - prev.x, raw[i].z - prev.z) > 1.5 || i === raw.length - 1) {
      deduped.push(raw[i]);
    }
  }
  return deduped;
}
