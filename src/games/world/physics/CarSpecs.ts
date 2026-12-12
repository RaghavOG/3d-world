/**
 * Drivable car catalogue. All speeds are m/s, accelerations m/s^2.
 * Each car is a distinct handling package: the physics (VehiclePhysics) is
 * configured from the spec of whichever car the player is currently sitting in.
 */
export interface CarSpec {
  id: string;
  name: string;
  tagline: string;
  /** Body & neon underglow colour */
  color: number;
  /** AssetLoader key of a GLB model (undefined = Roadster OBJ / procedural widebody) */
  modelKey?: string;
  /** Visual length the GLB is normalised to (metres) */
  modelLength?: number;
  /** Optional flashing emergency lightbar on roof */
  hasPoliceLightbar?: boolean;
  /** Optional subtle painted body tint over shared GLB model */
  accentTint?: number;

  maxSpeed: number; // top speed on the road
  boostSpeed: number; // top speed with nitro
  peakAccel: number; // punchy launch acceleration at low speed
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
    tagline: 'Balanced twin-turbo open-top sports car',
    color: 0x00f0ff,
    maxSpeed: 58,
    boostSpeed: 76,
    peakAccel: 13.0,
    boostAccel: 20.0,
    brakeDecel: 30,
    reverseMax: 14,
    grip: 13.5,
    driftGrip: 2.8,
    maxSteer: 0.62,
    wheelbase: 2.85,
    mass: 1220,
    gears: 6,
    halfExtents: [0.95, 0.45, 2.15],
  },
  {
    id: 'volt-gt',
    name: 'Volt GT',
    tagline: 'Electric track racer — razor turn-in & top speed',
    color: 0xa855f7,
    modelKey: 'race-future',
    modelLength: 4.5,
    maxSpeed: 68,
    boostSpeed: 88,
    peakAccel: 16.5,
    boostAccel: 24.0,
    brakeDecel: 34,
    reverseMax: 13,
    grip: 15.0,
    driftGrip: 3.1,
    maxSteer: 0.56,
    wheelbase: 2.7,
    mass: 1100,
    gears: 7,
    halfExtents: [0.95, 0.4, 2.2],
  },
  {
    id: 'titan-suv',
    name: 'Titan SUV',
    tagline: 'Heavy AWD luxury cruiser — unstoppable stability',
    color: 0xf59e0b,
    modelKey: 'suv-luxury',
    modelLength: 4.9,
    maxSpeed: 48,
    boostSpeed: 62,
    peakAccel: 9.8,
    boostAccel: 15.0,
    brakeDecel: 24,
    reverseMax: 11,
    grip: 11.5,
    driftGrip: 3.6,
    maxSteer: 0.54,
    wheelbase: 3.15,
    mass: 2150,
    gears: 5,
    halfExtents: [1.05, 0.65, 2.4],
  },
  {
    id: 'interceptor',
    name: 'Interceptor',
    tagline: 'Highway pursuit sedan with active roof lightbar',
    color: 0x3b82f6,
    modelKey: 'police',
    modelLength: 4.7,
    hasPoliceLightbar: true,
    maxSpeed: 62,
    boostSpeed: 80,
    peakAccel: 14.5,
    boostAccel: 22.0,
    brakeDecel: 32,
    reverseMax: 14,
    grip: 14.0,
    driftGrip: 2.9,
    maxSteer: 0.6,
    wheelbase: 2.8,
    mass: 1480,
    gears: 6,
    halfExtents: [0.95, 0.55, 2.3],
  },
  {
    id: 'crimson-coupe',
    name: 'Crimson RS Coupe',
    tagline: 'Lightweight street coupe — crisp throttle & agile drifts',
    color: 0xf43f5e,
    modelKey: 'sedan-sports',
    modelLength: 4.5,
    accentTint: 0xfb7185,
    maxSpeed: 61,
    boostSpeed: 79,
    peakAccel: 14.2,
    boostAccel: 21.5,
    brakeDecel: 31,
    reverseMax: 13,
    grip: 13.0,
    driftGrip: 2.4,
    maxSteer: 0.64,
    wheelbase: 2.75,
    mass: 1260,
    gears: 6,
    halfExtents: [0.95, 0.48, 2.2],
  },
  {
    id: 'venom-x1',
    name: 'Venom X1 Hyper',
    tagline: 'Emerald aero hypercar — fastest acceleration in IRAYA 3D',
    color: 0x10b981,
    modelKey: 'race-future',
    modelLength: 4.65,
    accentTint: 0x34d399,
    maxSpeed: 74,
    boostSpeed: 94,
    peakAccel: 18.0,
    boostAccel: 26.5,
    brakeDecel: 36,
    reverseMax: 14,
    grip: 16.0,
    driftGrip: 3.3,
    maxSteer: 0.58,
    wheelbase: 2.68,
    mass: 1050,
    gears: 7,
    halfExtents: [0.96, 0.4, 2.25],
  },
  {
    id: 'phantom-drift',
    name: 'Phantom Drift Spec',
    tagline: 'Widebody gold-carbon tuner built for long highway drifts',
    color: 0xfbbf24,
    maxSpeed: 63,
    boostSpeed: 82,
    peakAccel: 15.0,
    boostAccel: 22.5,
    brakeDecel: 30,
    reverseMax: 14,
    grip: 12.2,
    driftGrip: 2.0,
    maxSteer: 0.68,
    wheelbase: 2.72,
    mass: 1180,
    gears: 6,
    halfExtents: [1.05, 0.45, 2.25],
  },
];
