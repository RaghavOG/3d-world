import * as THREE from 'three';

export interface DirectionGantryDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  topLabel: string;
  directions: string;
}

export interface StuntRampDef {
  id: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
}

export interface SpeedTrapDef {
  id: string;
  label: string;
  x: number;
  z: number;
  minKmh: number;
}

export const DIRECTION_GANTRIES: DirectionGantryDef[] = [
  {
    id: 'gantry-north',
    x: 40,
    z: -102,
    rotY: 0,
    topLabel: 'MIDTOWN EXPRESSWAY',
    directions: '← HOSPITAL / CHESS    •    ↑ RING PLAZA    •    POLICE HQ →',
  },
  {
    id: 'gantry-south',
    x: 40,
    z: 74,
    rotY: 0,
    topLabel: 'DOWNTOWN INTERCHANGE',
    directions: '← CAFE / SCHOOL    •    ↓ SCENIC EV & RING    •    HARBOR →',
  },
  {
    id: 'gantry-east',
    x: 175,
    z: 40,
    rotY: Math.PI / 2,
    topLabel: 'EAST HARBOR CORRIDOR',
    directions: '← BOWLING / MALL    •    ↑ AIR HOCKEY    •    CANAL BRIDGES →',
  },
  {
    id: 'gantry-west',
    x: -95,
    z: 40,
    rotY: Math.PI / 2,
    topLabel: 'WEST CYBER CORRIDOR',
    directions: '← SCHOOL / FIREHOUSE    •    ↑ TIC-TAC-TOE    •    PLAZA →',
  },
];

export const STUNT_RAMPS: StuntRampDef[] = [
  { id: 'ramp-scenic', label: 'Scenic Ave Jump', x: 40, z: 215, rotY: 0 },
  { id: 'ramp-harbor', label: 'Harbor Bridge Boost', x: 268, z: 40, rotY: Math.PI / 2 },
  { id: 'ramp-ring-n', label: 'North Ring Ramp', x: 40, z: -260, rotY: 0 },
  { id: 'ramp-west-ave', label: 'West Quarter Ramp', x: -120, z: -40, rotY: Math.PI },
];

export const SPEED_TRAPS: SpeedTrapDef[] = [
  { id: 'trap-scenic', label: 'Scenic Straight Trap', x: 40, z: 265, minKmh: 150 },
  { id: 'trap-harbor', label: 'Harbor Bridge Trap', x: 328, z: 40, minKmh: 145 },
  { id: 'trap-ring-e', label: 'East Ring Trap', x: 300, z: 120, minKmh: 155 },
  { id: 'trap-midtown', label: 'Midtown N-S Trap', x: 40, z: -155, minKmh: 145 },
];

function makeGantrySignMesh(topLabel: string, directions: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.beginPath();
  ctx.roundRect(6, 6, 756, 148, 16);
  ctx.fill();
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#a7f3d0';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topLabel, 384, 52);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px sans-serif';
  ctx.fillText(directions, 384, 112);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(13.5, 2.8),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
}

export function buildWorldExtras(): { group: THREE.Group; pulses: THREE.Mesh[] } {
  const group = new THREE.Group();
  const pulses: THREE.Mesh[] = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const neonOrange = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const neonCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

  // 1. Overhead Highway Direction Gantries
  for (const gDef of DIRECTION_GANTRIES) {
    const gg = new THREE.Group();
    gg.position.set(gDef.x, 0, gDef.z);
    gg.rotation.y = gDef.rotY;

    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), steelMat);
    pL.position.set(-9.4, 3.8, 0);
    const pR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), steelMat);
    pR.position.set(9.4, 3.8, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.5, 0.5), steelMat);
    beam.position.set(0, 7.3, 0);
    const sign = makeGantrySignMesh(gDef.topLabel, gDef.directions);
    sign.position.set(0, 6.2, 0.32);
    gg.add(pL, pR, beam, sign);
    group.add(gg);
  }

  // 2. Neon Stunt Jump Ramps
  for (const r of STUNT_RAMPS) {
    const rg = new THREE.Group();
    rg.position.set(r.x, 0, r.z);
    rg.rotation.y = r.rotY;

    // Inclined wedge ramp slab
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 7.4), rampMat);
    deck.position.set(0, 0.72, 0);
    deck.rotation.x = 0.21;
    const lip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.24), neonOrange);
    lip.position.set(0, 1.5, -3.5);
    const chevron = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.0), neonCyan);
    chevron.rotation.x = -Math.PI / 2 + 0.21;
    chevron.position.set(0, 0.88, 0);
    rg.add(deck, lip, chevron);
    group.add(rg);
  }

  // 3. Speed Camera Traps
  for (const t of SPEED_TRAPS) {
    const tg = new THREE.Group();
    tg.position.set(t.x, 0, t.z);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 10), steelMat);
    mast.position.set(9.8, 2.6, 0);
    const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.65), steelMat);
    camBox.position.set(9.5, 5.1, 0);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), neonOrange);
    flash.position.set(9.0, 5.1, 0);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.4, 32),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    pulses.push(ring);
    tg.add(mast, camBox, flash, ring);
    group.add(tg);
  }

  return { group, pulses };
}
