import * as THREE from 'three';

export interface GoldenOrbDef {
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface CityMissionDef {
  id: string;
  title: string;
  pickupLabel: string;
  pickupX: number;
  pickupZ: number;
  dropoffLabel: string;
  dropoffX: number;
  dropoffZ: number;
  timeLimitSec: number;
  rewardCoins: number;
  rewardXp: number;
}

/** 20 Golden IRAYA Orbs placed across plazas, roundabouts, harbor bridges, and arenas */
export const GOLDEN_ORBS: GoldenOrbDef[] = [
  { id: 'orb-plaza', label: 'Central Plaza Heart', x: 0, z: 14 },
  { id: 'orb-scenic', label: 'Scenic Avenue Start', x: 40, z: 165 },
  { id: 'orb-wwe', label: 'WrestleColosseum Arch', x: 0, z: -66 },
  { id: 'orb-ttt', label: 'Cyber Arcade Steps', x: -60, z: -35 },
  { id: 'orb-c4', label: 'Connect 4 Plaza', x: 60, z: -35 },
  { id: 'orb-chess', label: 'Grand Chess Lawn', x: -82, z: 54 },
  { id: 'orb-golf', label: 'Mini Golf Tee', x: 112, z: -140 },
  { id: 'orb-darts', label: 'Darts Club Alley', x: -18, z: 110 },
  { id: 'orb-tt', label: 'Ping-Pong Courtyard', x: -142, z: 118 },
  { id: 'orb-bowl', label: 'Bowling Palace Entry', x: 155, z: 62 },
  { id: 'orb-pool', label: 'Billiards Club Porch', x: -15, z: -136 },
  { id: 'orb-stack', label: 'Tower Stacker Plaza', x: -138, z: -78 },
  { id: 'orb-hockey', label: 'Air Hockey Rink', x: 138, z: -78 },
  { id: 'orb-rb-n', label: 'North Ring Plaza', x: 40, z: -206 },
  { id: 'orb-rb-s', label: 'South Ring Plaza', x: 40, z: 286 },
  { id: 'orb-rb-e', label: 'East Ring Plaza', x: 286, z: 40 },
  { id: 'orb-rb-w', label: 'West Ring Plaza', x: -206, z: 40 },
  { id: 'orb-bridge-c', label: 'Central Harbor Bridge', x: 328, z: 40 },
  { id: 'orb-bridge-n', label: 'North Harbor Bridge', x: 328, z: -120 },
  { id: 'orb-bridge-s', label: 'South Harbor Bridge', x: 328, z: 200 },
];

/** Timed City Delivery & Civic Quests using the city's commercial and civic landmarks */
export const CITY_MISSIONS: CityMissionDef[] = [
  {
    id: 'mission-freshmart',
    title: 'FreshMart Express Delivery',
    pickupLabel: 'FreshMart Supermarket',
    pickupX: 20,
    pickupZ: 152,
    dropoffLabel: 'Spice Garden Diner',
    dropoffX: 100,
    dropoffZ: 128,
    timeLimitSec: 55,
    rewardCoins: 220,
    rewardXp: 200,
  },
  {
    id: 'mission-bank',
    title: 'Apex Vault Armored Run',
    pickupLabel: 'Apex National Bank',
    pickupX: 20,
    pickupZ: -44,
    dropoffLabel: 'Civic Tech & Post Hub',
    dropoffX: 218,
    dropoffZ: 268,
    timeLimitSec: 75,
    rewardCoins: 280,
    rewardXp: 260,
  },
  {
    id: 'mission-police',
    title: 'Precinct Intercept Dispatch',
    pickupLabel: 'Central Police HQ',
    pickupX: 58,
    pickupZ: -162,
    dropoffLabel: 'East Ring Harbor Plaza',
    dropoffX: 286,
    dropoffZ: 40,
    timeLimitSec: 65,
    rewardCoins: 260,
    rewardXp: 240,
  },
  {
    id: 'mission-fire',
    title: 'Engine 04 Emergency Sprint',
    pickupLabel: 'Engine 04 Firehouse',
    pickupX: -154,
    pickupZ: 82,
    dropoffLabel: 'IRAYA High School',
    dropoffX: -152,
    dropoffZ: 10,
    timeLimitSec: 50,
    rewardCoins: 200,
    rewardXp: 190,
  },
];

export function buildGoldenOrbsGroup(collectedIds: string[]): {
  group: THREE.Group;
  orbMeshes: Map<string, THREE.Mesh>;
} {
  const group = new THREE.Group();
  const orbMeshes = new Map<string, THREE.Mesh>();
  const collectedSet = new Set(collectedIds);

  const orbGeo = new THREE.OctahedronGeometry(0.65, 1);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.8,
  });

  for (const def of GOLDEN_ORBS) {
    if (collectedSet.has(def.id)) continue;
    const mesh = new THREE.Mesh(orbGeo, orbMat);
    mesh.position.set(def.x, 1.35, def.z);
    group.add(mesh);
    orbMeshes.set(def.id, mesh);
  }

  return { group, orbMeshes };
}
