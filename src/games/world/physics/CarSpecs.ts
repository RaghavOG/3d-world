/**
 * Drivable car catalogue. All speeds are m/s, accelerations m/s^2.
 * Each car is a distinct handling package: the physics (VehiclePhysics) is
 * configured from the spec of whichever car the player is currently sitting in.
 */
export interface CarSpec {
  id: string;
  name: string;
  tagline: string;
  /** Body colour for the procedural fallback body */
  color: number;
  /** AssetLoader key of a GLB model (undefined = Roadster OBJ / procedural) */
  modelKey?: string;
  /** Visual length the GLB is normalised to (metres) */
  modelLength?: number;

  maxSpeed: number; // top speed on the road
  boostSpeed: number; // top speed with nitro
  peakAccel: number; // launch acceleration at low speed
  boostAccel: number;
  brakeDecel: number;
  reverseMax: number;
  grip: number; // lateral grip (higher = planted)
  driftGrip: number; // lateral grip with handbrake
  maxSteer: number; // max front wheel angle (rad)
  wheelbase: number; // metres
  mass: number;
  gears: number;
  /** Half extents of the physics box (x, y, z) */
  halfExtents: [number, number, number];
}

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'roadster',
    name: 'Apex Roadster',
    tagline: 'Balanced open-top sports car',
    color: 0x00f0ff,
    maxSpeed: 56,
    boostSpeed: 72,
    peakAccel: 9.0,
    boostAccel: 14.0,
    brakeDecel: 26,
    reverseMax: 12,
    grip: 11,
    driftGrip: 2.4,
    maxSteer: 0.6,
    wheelbase: 2.9,
    mass: 1250,
    gears: 6,
    halfExtents: [0.95, 0.45, 2.15],
  },
  {
    id: 'volt-gt',
    name: 'Volt GT',
    tagline: 'Future racer - fastest, twitchy',
    color: 0xa855f7,
    modelKey: 'race-future',
    modelLength: 4.5,
    maxSpeed: 66,
    boostSpeed: 84,
    peakAccel: 12.0,
    boostAccel: 17.0,
    brakeDecel: 30,
    reverseMax: 11,
    grip: 13,
    driftGrip: 2.8,
    maxSteer: 0.52,
    wheelbase: 2.7,
    mass: 1100,
    gears: 7,
    halfExtents: [0.95, 0.4, 2.2],
  },
  {
    id: 'titan-suv',
    name: 'Titan SUV',
    tagline: 'Heavy, stable, slow to launch',
    color: 0xf59e0b,
    modelKey: 'suv-luxury',
    modelLength: 4.9,
    maxSpeed: 44,
    boostSpeed: 56,
    peakAccel: 6.0,
    boostAccel: 9.5,
    brakeDecel: 20,
    reverseMax: 9,
    grip: 9,
    driftGrip: 3.4,
    maxSteer: 0.5,
    wheelbase: 3.2,
    mass: 2200,
    gears: 5,
    halfExtents: [1.05, 0.65, 2.4],
  },
  {
    id: 'interceptor',
    name: 'Interceptor',
    tagline: 'Pursuit sedan - quick and agile',
    color: 0x3b82f6,
    modelKey: 'police',
    modelLength: 4.7,
    maxSpeed: 58,
    boostSpeed: 74,
    peakAccel: 10.0,
    boostAccel: 15.0,
    brakeDecel: 28,
    reverseMax: 11,
    grip: 12,
    driftGrip: 2.6,
    maxSteer: 0.58,
    wheelbase: 2.8,
    mass: 1500,
    gears: 6,
    halfExtents: [0.95, 0.55, 2.3],
  },
];
