import * as THREE from 'three';

export interface VoxelAvatarConfig {
  skinColor?: number;
  hoodieColor?: number;
  pantsColor?: number;
  hairColor?: number;
  headphoneColor?: number;
}

/* ------------------------------------------------------------------------------------------
 * Combat animation system
 *
 * The avatar is a small skeleton of nested groups:
 *   group (placement/facing, owned by the game)
 *    └ body            – pivot at the feet: fall-over, crouch, lunge
 *       ├ legs         – hip pivot, knee (shin) joint
 *       └ upperPivot   – pivot at the hips: lean / twist of the whole upper body
 *           └ torso, head, arms (shoulder pivot, elbow/forearm joint)
 *
 * A pose is a set of joint angles. Clips are keyframe lists of (partial) poses; the sampler
 * blends keyframes with smoothstep and the avatar eases its current pose toward the sample.
 * ---------------------------------------------------------------------------------------- */

type PoseKey =
  | 'lax' | 'lay' | 'laz' | 'lex' // left arm shoulder x/y/z, elbow
  | 'rax' | 'ray' | 'raz' | 'rex'
  | 'llx' | 'llz' | 'lkx' // left leg hip x/z, knee
  | 'rlx' | 'rlz' | 'rkx'
  | 'hx' | 'hy' // head
  | 'ux' | 'uy' | 'uz' // upper body lean/twist/side-lean
  | 'by' | 'bz' | 'bx'; // body offset up / forward, body pitch (falling)

type Pose = Record<PoseKey, number>;

const POSE_KEYS: PoseKey[] = [
  'lax', 'lay', 'laz', 'lex', 'rax', 'ray', 'raz', 'rex',
  'llx', 'llz', 'lkx', 'rlx', 'rlz', 'rkx',
  'hx', 'hy', 'ux', 'uy', 'uz', 'by', 'bz', 'bx',
];

const makePose = (p: Partial<Pose> = {}): Pose => {
  const out = {} as Pose;
  POSE_KEYS.forEach((k) => (out[k] = 0));
  return Object.assign(out, p);
};

/** Boxer's fighting stance - the base every clip is expressed against */
const STANCE: Pose = makePose({
  lax: -0.9, laz: 0.22, lex: -1.35,
  rax: -0.8, raz: -0.22, rex: -1.5,
  llx: -0.28, lkx: 0.3,
  rlx: 0.34, rkx: 0.5,
  ux: 0.12, uy: 0.12, hx: 0.04,
});

const GUARD: Pose = { ...STANCE, ...makePose({
  lax: -1.25, laz: 0.5, lex: -2.0,
  rax: -1.25, raz: -0.5, rex: -2.0,
  llx: -0.2, lkx: 0.55, rlx: 0.25, rkx: 0.65,
  ux: 0.32, by: -0.06, hx: 0.12,
}) };

const LYING: Partial<Pose> = {
  bx: -Math.PI / 2, by: 0.17,
  lax: -0.25, laz: 0.8, lex: -0.2, rax: -0.25, raz: -0.8, rex: -0.2,
  llx: 0.0, llz: 0.15, lkx: 0.1, rlx: 0.0, rlz: -0.15, rkx: 0.1,
  hx: -0.1, ux: 0, uy: 0,
};

interface Keyframe { t: number; p: Partial<Pose> }
interface Clip {
  duration: number;
  /** moment (s) the strike connects - the game applies damage at this point */
  impact?: number;
  frames: Keyframe[];
  /** freeze on the last pose instead of returning to stance */
  hold?: boolean;
  loop?: boolean;
  /** clip started automatically when this one ends */
  next?: string;
  /** swap which side of the body the clip is mirrored on */
}

const CLIPS: Record<string, Clip> = {
  // Lead-hand jab: quick, snappy
  jab: {
    duration: 0.42, impact: 0.15,
    frames: [
      { t: 0, p: {} },
      { t: 0.07, p: { lax: -0.75, lex: -1.7, uy: 0.35, ux: 0.18, bz: -0.04 } },
      { t: 0.15, p: { lax: -1.52, lex: -0.08, laz: 0.04, uy: -0.28, ux: 0.24, bz: 0.14, hy: 0.14, llx: -0.45 } },
      { t: 0.23, p: { lax: -1.5, lex: -0.12, laz: 0.05, uy: -0.25, ux: 0.22, bz: 0.12, hy: 0.12 } },
      { t: 0.42, p: {} },
    ],
  },
  // Rear-hand cross: slower, harder, whole-body rotation
  cross: {
    duration: 0.55, impact: 0.2,
    frames: [
      { t: 0, p: {} },
      { t: 0.1, p: { rax: -0.55, rex: -2.0, uy: 0.65, ux: 0.2, bz: -0.07, rlx: 0.45 } },
      { t: 0.2, p: { rax: -1.55, rex: -0.05, raz: 0.0, uy: -0.62, ux: 0.3, bz: 0.26, hy: 0.22, rlx: 0.12, rkx: 0.2, lax: -1.1, lex: -1.9 } },
      { t: 0.3, p: { rax: -1.5, rex: -0.1, raz: 0.0, uy: -0.55, ux: 0.28, bz: 0.22, hy: 0.2, rlx: 0.12, lax: -1.1, lex: -1.9 } },
      { t: 0.55, p: {} },
    ],
  },
  // Rising launcher uppercut (3rd hit in rapid punch combo!)
  uppercut: {
    duration: 0.62, impact: 0.24,
    frames: [
      { t: 0, p: {} },
      { t: 0.1, p: { by: -0.16, ux: 0.42, uy: 0.48, rax: -0.2, rex: -1.95, lkx: 0.75, rkx: 0.75, lax: -1.15, lex: -1.85 } },
      { t: 0.24, p: { by: 0.14, bz: 0.24, ux: -0.22, uy: -0.46, rax: -2.35, rex: -0.65, raz: -0.06, lkx: 0.15, rkx: 0.15, hx: -0.2 } },
      { t: 0.38, p: { by: 0.08, bz: 0.18, ux: -0.18, uy: -0.4, rax: -2.25, rex: -0.75 } },
      { t: 0.62, p: {} },
    ],
  },
  // Championship entrance / hype flex
  taunt: {
    duration: 1.1,
    frames: [
      { t: 0, p: {} },
      { t: 0.25, p: { lax: -2.1, laz: 0.9, lex: -1.6, rax: -2.1, raz: -0.9, rex: -1.6, ux: -0.14, hx: -0.22, by: 0.06 } },
      { t: 0.65, p: { lax: -2.35, laz: 1.05, lex: -1.75, rax: -2.35, raz: -1.05, rex: -1.75, ux: -0.18, hx: -0.28, by: 0.1 } },
      { t: 1.1, p: {} },
    ],
  },
  // Roundhouse kick: chamber, whip, recoil
  kick: {
    duration: 0.8, impact: 0.3,
    frames: [
      { t: 0, p: {} },
      { t: 0.14, p: { rlx: -1.05, rkx: 1.7, llx: 0.05, lkx: 0.15, ux: -0.05, uy: 0.4, laz: 0.7, raz: -0.7, lax: -0.6, rax: -0.6, lex: -0.5, rex: -0.5, bz: -0.05 } },
      { t: 0.3, p: { rlx: -1.58, rlz: 0.25, rkx: 0.05, llx: 0.08, lkx: 0.1, ux: -0.42, uy: -0.3, laz: 0.95, raz: -0.95, lax: -0.5, rax: -0.7, lex: -0.4, rex: -0.4, bz: 0.12, hx: -0.15 } },
      { t: 0.42, p: { rlx: -1.5, rlz: 0.22, rkx: 0.1, llx: 0.08, lkx: 0.1, ux: -0.38, uy: -0.25, laz: 0.9, raz: -0.9, lax: -0.5, rax: -0.7, bz: 0.1 } },
      { t: 0.62, p: { rlx: -0.7, rkx: 1.2, ux: 0.05, uy: 0.2, laz: 0.5, raz: -0.5 } },
      { t: 0.8, p: {} },
    ],
  },
  // Power slam (attacker): grab, hoist overhead, drive down
  finisher: {
    duration: 1.8, impact: 1.05,
    frames: [
      { t: 0, p: {} },
      { t: 0.3, p: { lax: -1.45, lex: -0.25, laz: 0.1, rax: -1.45, rex: -0.25, raz: -0.1, ux: 0.4, bz: 0.18, lkx: 0.7, rkx: 0.7, llx: -0.5, rlx: 0.1 } },
      { t: 0.55, p: { lax: -1.9, lex: -0.15, laz: 0.1, rax: -1.9, rex: -0.15, raz: -0.1, ux: 0.1, by: -0.06, lkx: 0.9, rkx: 0.9, llx: -0.4, rlx: 0.0 } },
      { t: 0.85, p: { lax: -3.05, lex: -0.05, laz: 0.14, rax: -3.05, rex: -0.05, raz: -0.14, ux: -0.28, by: 0.02, lkx: 0.25, rkx: 0.25, llx: -0.2, rlx: 0.2, hx: -0.3 } },
      { t: 1.05, p: { lax: -1.0, lex: -0.1, laz: 0.1, rax: -1.0, rex: -0.1, raz: -0.1, ux: 0.75, by: -0.18, bz: 0.2, lkx: 0.95, rkx: 0.95, llx: -0.6, rlx: 0.4, hx: 0.3 } },
      { t: 1.3, p: { lax: -0.9, lex: -0.4, rax: -0.9, rex: -0.4, ux: 0.6, by: -0.14, bz: 0.15, lkx: 0.8, rkx: 0.8, hx: 0.25 } },
      { t: 1.8, p: {} },
    ],
  },
  // Power slam (victim): hoisted, thrown flat on the mat, then gets up
  slammed: {
    duration: 2.8, impact: 1.05,
    next: 'getup',
    frames: [
      { t: 0, p: {} },
      { t: 0.3, p: { ux: 0.55, hx: 0.35, lax: -0.5, laz: 0.5, rax: -0.5, raz: -0.5, lex: -0.5, rex: -0.5, by: 0.1, bx: -0.1 } },
      { t: 0.6, p: { ux: 0.1, lax: -1.5, laz: 0.6, rax: -1.5, raz: -0.6, lex: -0.3, rex: -0.3, by: 0.55, bx: -0.55, llx: 0.4, rlx: 0.4, lkx: 0.5, rkx: 0.5 } },
      { t: 0.88, p: { by: 1.75, bx: -1.2, bz: 0.2, ux: -0.1, lax: -2.4, laz: 0.4, rax: -2.4, raz: -0.4, lex: -0.2, rex: -0.2, llx: 0.2, rlx: 0.3, lkx: 0.3, rkx: 0.3, hx: -0.3 } },
      { t: 1.05, p: { ...LYING } },
      { t: 1.12, p: { ...LYING, by: 0.24, lax: -0.1, rax: -0.1 } },
      { t: 1.2, p: { ...LYING } },
      { t: 2.2, p: { ...LYING, hx: -0.2 } },
      { t: 2.8, p: { ...LYING } },
    ],
  },
  // Standing up off the mat
  getup: {
    duration: 1.0,
    frames: [
      { t: 0, p: { ...LYING } },
      { t: 0.35, p: { bx: -0.8, by: 0.12, ux: 0.6, lax: -0.6, laz: 0.4, rax: -0.6, raz: -0.4, lkx: 1.2, rkx: 1.2, llx: -1.0, rlx: -0.9, hx: 0.2 } },
      { t: 0.7, p: { bx: -0.1, by: -0.2, ux: 0.5, lkx: 1.0, rkx: 1.0, llx: -0.6, rlx: -0.2, lax: -1.0, rax: -1.0, hx: 0.15 } },
      { t: 1.0, p: {} },
    ],
  },
  // Taking a clean hit to the head/body
  hit: {
    duration: 0.42,
    frames: [
      { t: 0, p: {} },
      { t: 0.07, p: { ux: -0.38, hx: -0.5, bz: -0.14, lax: -0.4, rax: -0.5, lex: -0.9, rex: -1.0, laz: 0.7, raz: -0.7, llx: -0.1, rlx: 0.6 } },
      { t: 0.2, p: { ux: -0.3, hx: -0.4, bz: -0.1, lax: -0.5, rax: -0.55, lex: -1.0, rex: -1.1, laz: 0.6, raz: -0.6 } },
      { t: 0.42, p: {} },
    ],
  },
  // Heavy blow: stagger backwards
  hit_heavy: {
    duration: 0.8,
    frames: [
      { t: 0, p: {} },
      { t: 0.1, p: { ux: -0.55, hx: -0.7, bz: -0.2, by: 0.04, lax: -0.1, rax: -0.2, laz: 1.0, raz: -1.0, lex: -0.4, rex: -0.4, llx: 0.2, rlx: 0.8, lkx: 0.5, rkx: 0.2 } },
      { t: 0.3, p: { ux: -0.4, hx: -0.5, bz: -0.12, lax: -0.3, rax: -0.3, laz: 0.9, raz: -0.9, lex: -0.5, rex: -0.5, llx: -0.5, rlx: 0.5 } },
      { t: 0.55, p: { ux: 0.15, hx: 0.1 } },
      { t: 0.8, p: {} },
    ],
  },
  // Blocked strike - shake but stay up
  guard_hit: {
    duration: 0.25,
    frames: [
      { t: 0, p: { ...GUARD } },
      { t: 0.06, p: { ...GUARD, ux: 0.12, bz: -0.1, hx: -0.1 } },
      { t: 0.25, p: { ...GUARD } },
    ],
  },
  // Knocked out: collapse and stay down
  ko: {
    duration: 1.1, hold: true,
    frames: [
      { t: 0, p: {} },
      { t: 0.15, p: { ux: -0.5, hx: -0.6, bz: -0.15, lax: -0.2, rax: -0.2, laz: 1.0, raz: -1.0, llx: 0.3, rlx: 0.7, lkx: 0.7, rkx: 0.3 } },
      { t: 0.5, p: { bx: -1.1, by: 0.45, bz: -0.4, ux: -0.2, lax: -0.5, rax: -0.5, laz: 0.9, raz: -0.9, lkx: 0.6, rkx: 0.4, llx: 0.3, rlx: 0.2 } },
      { t: 0.75, p: { ...LYING, by: 0.26 } },
      { t: 0.9, p: { ...LYING, by: 0.19 } },
      { t: 1.1, p: { ...LYING } },
    ],
  },
  // Stay flat on the mat (used when a slam finishes the match)
  down: {
    duration: 0.3, hold: true,
    frames: [
      { t: 0, p: { ...LYING } },
      { t: 0.3, p: { ...LYING } },
    ],
  },
  // Champion celebration (loops)
  victory: {
    duration: 1.2, loop: true,
    frames: [
      { t: 0, p: { lax: -3.0, lex: -0.1, laz: 0.4, rax: -2.9, rex: -0.1, raz: -0.4, ux: -0.08, hx: -0.25, by: 0, llx: -0.1, rlx: 0.1, lkx: 0.2, rkx: 0.2 } },
      { t: 0.3, p: { lax: -2.8, lex: -0.1, laz: 0.55, rax: -3.1, rex: -0.1, raz: -0.3, ux: -0.05, hx: -0.2, by: 0.22, llx: -0.2, rlx: 0.2, lkx: 0.1, rkx: 0.1 } },
      { t: 0.6, p: { lax: -2.9, lex: -0.1, laz: 0.4, rax: -2.9, rex: -0.1, raz: -0.4, ux: -0.1, hx: -0.25, by: 0, llx: -0.1, rlx: 0.1, lkx: 0.25, rkx: 0.25 } },
      { t: 0.9, p: { lax: -3.1, lex: -0.1, laz: 0.3, rax: -2.8, rex: -0.1, raz: -0.55, ux: -0.05, hx: -0.2, by: 0.22, llx: -0.2, rlx: 0.2, lkx: 0.1, rkx: 0.1 } },
      { t: 1.2, p: { lax: -3.0, lex: -0.1, laz: 0.4, rax: -2.9, rex: -0.1, raz: -0.4, ux: -0.08, hx: -0.25, by: 0, llx: -0.1, rlx: 0.1, lkx: 0.2, rkx: 0.2 } },
    ],
  },
};

/** Timing info the game needs (impact frame, total length) without touching animation internals */
export const COMBAT_CLIP_INFO: Record<string, { duration: number; impact: number }> = Object.fromEntries(
  Object.entries(CLIPS).map(([k, c]) => [k, { duration: c.duration, impact: c.impact ?? 0 }])
);

const smooth = (x: number) => x * x * (3 - 2 * x);

/** Shared geometry & material cache across all VoxelAvatar instances (player, NPCs, citizens, drivers) */
const AVATAR_GEO_POOL = {
  torso: new THREE.BoxGeometry(0.52, 0.75, 0.28),
  pocket: new THREE.BoxGeometry(0.38, 0.22, 0.05),
  head: new THREE.BoxGeometry(0.5, 0.5, 0.5),
  hairTop: new THREE.BoxGeometry(0.54, 0.18, 0.54),
  hairBangs: new THREE.BoxGeometry(0.54, 0.14, 0.15),
  eyeWhite: new THREE.BoxGeometry(0.1, 0.08, 0.01),
  iris: new THREE.BoxGeometry(0.06, 0.08, 0.015),
  pupil: new THREE.BoxGeometry(0.03, 0.06, 0.02),
  band: new THREE.BoxGeometry(0.56, 0.06, 0.14),
  earCup: new THREE.BoxGeometry(0.1, 0.22, 0.2),
  earGlow: new THREE.BoxGeometry(0.02, 0.12, 0.12),
  upperArm: new THREE.BoxGeometry(0.24, 0.38, 0.24),
  foreArm: new THREE.BoxGeometry(0.22, 0.34, 0.22),
  hand: new THREE.BoxGeometry(0.24, 0.16, 0.24),
  thigh: new THREE.BoxGeometry(0.25, 0.38, 0.25),
  shin: new THREE.BoxGeometry(0.23, 0.34, 0.23),
  shoe: new THREE.BoxGeometry(0.25, 0.14, 0.34),
};

const AVATAR_MAT_CACHE = {
  darkAccent: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }),
  shoe: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
  eyeWhite: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  iris: new THREE.MeshBasicMaterial({ color: 0x0284c7 }),
  pupil: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  glowingCyan: new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
  stdByKey: new Map<string, THREE.MeshStandardMaterial>(),
  getStd(color: number, roughness: number, metalness: number = 0) {
    const k = `${color}_${roughness}_${metalness}`;
    let m = this.stdByKey.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      this.stdByKey.set(k, m);
    }
    return m;
  },
};

export class VoxelAvatar {
  public group: THREE.Group;
  /** Pivot at the feet (fall-over / lunge / crouch) */
  public body: THREE.Group;
  private upperPivot: THREE.Group;
  private upperInner: THREE.Group;

  // Body parts
  public headGroup: THREE.Group;
  public headMesh: THREE.Mesh;
  public torsoGroup: THREE.Group;
  public torsoMesh: THREE.Mesh;
  public leftArmGroup: THREE.Group;
  public rightArmGroup: THREE.Group;
  public leftLegGroup: THREE.Group;
  public rightLegGroup: THREE.Group;
  public leftForearm: THREE.Group;
  public rightForearm: THREE.Group;
  public leftShin: THREE.Group;
  public rightShin: THREE.Group;

  // Locomotion timers
  private walkTime = 0;

  // Combat animation state
  public combatMode = false;
  private pose: Pose = makePose(STANCE);
  private clipName: string | null = null;
  private clipT = 0;
  private clipSpeed = 1;
  private moveFwd = 0;
  private moveSide = 0;
  private locoPhase = 0;
  private idlePhase = Math.random() * 6;
  public isGuarding = false;

  public isSitting = false;

  constructor(config: VoxelAvatarConfig = {}) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.upperPivot = new THREE.Group();
    this.upperPivot.position.set(0, 0.8, 0);
    this.upperInner = new THREE.Group();
    this.upperInner.position.set(0, -0.8, 0);
    this.upperPivot.add(this.upperInner);
    this.body.add(this.upperPivot);

    const skinColor = config.skinColor ?? 0xffdbac;
    const hoodieColor = config.hoodieColor ?? 0x00f0ff;
    const pantsColor = config.pantsColor ?? 0x1e293b;
    const hairColor = config.hairColor ?? 0x332211;
    const headphoneColor = config.headphoneColor ?? 0xf43f5e;

    // Pooled Materials (shared across all roaming bots & drivers)
    const skinMat = AVATAR_MAT_CACHE.getStd(skinColor, 0.7);
    const hoodieMat = AVATAR_MAT_CACHE.getStd(hoodieColor, 0.5, 0.1);
    const darkAccentMat = AVATAR_MAT_CACHE.darkAccent;
    const pantsMat = AVATAR_MAT_CACHE.getStd(pantsColor, 0.8);
    const hairMat = AVATAR_MAT_CACHE.getStd(hairColor, 0.9);
    const shoeMat = AVATAR_MAT_CACHE.shoe;
    const headphoneMat = AVATAR_MAT_CACHE.getStd(headphoneColor, 0.3, 0.6);
    const glowingCyanMat = AVATAR_MAT_CACHE.glowingCyan;

    // 1. Torso
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.85, 0);

    this.torsoMesh = new THREE.Mesh(AVATAR_GEO_POOL.torso, hoodieMat);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    const pocket = new THREE.Mesh(AVATAR_GEO_POOL.pocket, darkAccentMat);
    pocket.position.set(0, -0.15, 0.145);
    this.torsoGroup.add(pocket);

    this.upperInner.add(this.torsoGroup);

    // 2. Head with detailed face, hair, and cyber headphones
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.48, 0);

    this.headMesh = new THREE.Mesh(AVATAR_GEO_POOL.head, skinMat);
    this.headMesh.castShadow = true;
    this.headGroup.add(this.headMesh);

    const hairTop = new THREE.Mesh(AVATAR_GEO_POOL.hairTop, hairMat);
    hairTop.position.y = 0.2;
    const hairBangs = new THREE.Mesh(AVATAR_GEO_POOL.hairBangs, hairMat);
    hairBangs.position.set(0, 0.18, 0.22);
    this.headGroup.add(hairTop, hairBangs);

    const createEye = (x: number) => {
      const white = new THREE.Mesh(AVATAR_GEO_POOL.eyeWhite, AVATAR_MAT_CACHE.eyeWhite);
      white.position.set(x, 0.02, 0.255);
      const iris = new THREE.Mesh(AVATAR_GEO_POOL.iris, AVATAR_MAT_CACHE.iris);
      iris.position.set(x + 0.015, 0.02, 0.256);
      const pupil = new THREE.Mesh(AVATAR_GEO_POOL.pupil, AVATAR_MAT_CACHE.pupil);
      pupil.position.set(x + 0.025, 0.02, 0.257);
      this.headGroup.add(white, iris, pupil);
    };
    createEye(-0.13);
    createEye(0.13);

    const band = new THREE.Mesh(AVATAR_GEO_POOL.band, headphoneMat);
    band.position.set(0, 0.26, 0);

    const leftCup = new THREE.Mesh(AVATAR_GEO_POOL.earCup, headphoneMat);
    leftCup.position.set(-0.28, 0.04, 0);

    const leftGlow = new THREE.Mesh(AVATAR_GEO_POOL.earGlow, glowingCyanMat);
    leftGlow.position.set(-0.33, 0.04, 0);

    const rightCup = new THREE.Mesh(AVATAR_GEO_POOL.earCup, headphoneMat);
    rightCup.position.set(0.28, 0.04, 0);

    const rightGlow = new THREE.Mesh(AVATAR_GEO_POOL.earGlow, glowingCyanMat);
    rightGlow.position.set(0.33, 0.04, 0);

    this.headGroup.add(band, leftCup, leftGlow, rightCup, rightGlow);
    this.upperInner.add(this.headGroup);

    // 3. Arms: upper arm + elbow joint (forearm & hand)
    const buildArm = (x: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(x, 1.2, 0);
      const upper = new THREE.Mesh(AVATAR_GEO_POOL.upperArm, hoodieMat);
      upper.position.y = -0.17;
      upper.castShadow = true;
      const elbow = new THREE.Group();
      elbow.position.y = -0.36;
      const fore = new THREE.Mesh(AVATAR_GEO_POOL.foreArm, hoodieMat);
      fore.position.y = -0.16;
      fore.castShadow = true;
      const hand = new THREE.Mesh(AVATAR_GEO_POOL.hand, skinMat);
      hand.position.y = -0.34;
      elbow.add(fore, hand);
      shoulder.add(upper, elbow);
      this.upperInner.add(shoulder);
      return { shoulder, elbow };
    };
    const la = buildArm(-0.4);
    const ra = buildArm(0.4);
    this.leftArmGroup = la.shoulder;
    this.leftForearm = la.elbow;
    this.rightArmGroup = ra.shoulder;
    this.rightForearm = ra.elbow;

    // 4. Legs: thigh + knee joint (shin & shoe)
    const buildLeg = (x: number) => {
      const hip = new THREE.Group();
      hip.position.set(x, 0.74, 0);
      const thigh = new THREE.Mesh(AVATAR_GEO_POOL.thigh, pantsMat);
      thigh.position.y = -0.17;
      thigh.castShadow = true;
      const knee = new THREE.Group();
      knee.position.y = -0.36;
      const shin = new THREE.Mesh(AVATAR_GEO_POOL.shin, pantsMat);
      shin.position.y = -0.16;
      shin.castShadow = true;
      const shoe = new THREE.Mesh(AVATAR_GEO_POOL.shoe, shoeMat);
      shoe.position.set(0, -0.31, 0.05);
      knee.add(shin, shoe);
      hip.add(thigh, knee);
      this.body.add(hip);
      return { hip, knee };
    };
    const ll = buildLeg(-0.13);
    const rl = buildLeg(0.13);
    this.leftLegGroup = ll.hip;
    this.leftShin = ll.knee;
    this.rightLegGroup = rl.hip;
    this.rightShin = rl.knee;
  }

  // --- COMBAT API -----------------------------------------------------------------------

  /** Switch the avatar into / out of the fighter's stance animation system */
  public setCombatMode(on: boolean) {
    this.combatMode = on;
    this.clipName = null;
    this.clipT = 0;
    this.isGuarding = false;
    if (on) {
      this.pose = makePose(STANCE);
      this.applyPose(this.pose);
    } else {
      this.resetJoints();
    }
  }

  /** Movement relative to the opponent: fwd (+ toward / - away), side (strafe). Range -1..1 */
  public setCombatMotion(fwd: number, side: number) {
    this.moveFwd = fwd;
    this.moveSide = side;
  }

  public setGuarding(guarding: boolean) {
    this.isGuarding = guarding;
  }

  /** Play a named clip. Returns false if the clip is unknown. */
  public play(name: string, speed: number = 1): boolean {
    if (!CLIPS[name]) return false;
    this.clipName = name;
    this.clipT = 0;
    this.clipSpeed = speed;
    return true;
  }

  public get currentClip(): string | null {
    return this.clipName;
  }

  public get clipTime(): number {
    return this.clipT;
  }

  /** True while an action/reaction clip is playing (looping/held clips excluded) */
  public get isBusy(): boolean {
    if (!this.clipName) return false;
    const c = CLIPS[this.clipName];
    return !c.loop && !c.hold;
  }

  public get isDown(): boolean {
    return this.clipName === 'ko' || this.clipName === 'slammed' || this.clipName === 'getup' || this.clipName === 'down';
  }

  public clearClip() {
    this.clipName = null;
  }

  // Convenience wrappers kept for older callers
  public triggerPunch() { this.play('jab'); }
  public triggerKick() { this.play('kick'); }
  public triggerHitStun() { this.play('hit'); }
  public triggerFinisherAnimation() { this.play('finisher'); }

  private sampleClip(clip: Clip, t: number): Pose {
    const frames = clip.frames;
    if (t <= frames[0].t) return { ...STANCE, ...frames[0].p } as Pose;
    for (let i = 1; i < frames.length; i++) {
      if (t <= frames[i].t) {
        const a = { ...STANCE, ...frames[i - 1].p } as Pose;
        const b = { ...STANCE, ...frames[i].p } as Pose;
        const k = smooth((t - frames[i - 1].t) / Math.max(1e-4, frames[i].t - frames[i - 1].t));
        const out = makePose();
        for (const key of POSE_KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
        return out;
      }
    }
    return { ...STANCE, ...frames[frames.length - 1].p } as Pose;
  }

  private applyPose(p: Pose) {
    this.leftArmGroup.rotation.set(p.lax, p.lay, p.laz);
    this.leftForearm.rotation.set(p.lex, 0, 0);
    this.rightArmGroup.rotation.set(p.rax, p.ray, p.raz);
    this.rightForearm.rotation.set(p.rex, 0, 0);
    this.leftLegGroup.rotation.set(p.llx, 0, p.llz);
    this.leftShin.rotation.set(p.lkx, 0, 0);
    this.rightLegGroup.rotation.set(p.rlx, 0, p.rlz);
    this.rightShin.rotation.set(p.rkx, 0, 0);
    this.headGroup.rotation.set(p.hx, p.hy, 0);
    this.upperPivot.rotation.set(p.ux, p.uy, p.uz);
    this.body.position.set(0, p.by, p.bz);
    this.body.rotation.set(p.bx, 0, 0);
  }

  private resetJoints() {
    this.pose = makePose();
    this.applyPose(this.pose);
    this.upperPivot.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.leftForearm.rotation.set(0, 0, 0);
    this.rightForearm.rotation.set(0, 0, 0);
    this.leftShin.rotation.set(0, 0, 0);
    this.rightShin.rotation.set(0, 0, 0);
  }

  private updateCombat(delta: number) {
    this.idlePhase += delta;
    let target: Pose;
    let rate = 14;

    if (this.clipName) {
      const clip = CLIPS[this.clipName];
      this.clipT += delta * this.clipSpeed;
      if (this.clipT >= clip.duration) {
        if (clip.loop) {
          this.clipT -= clip.duration;
        } else if (clip.hold) {
          this.clipT = clip.duration;
        } else {
          const next = clip.next;
          this.clipName = null;
          if (next) this.play(next);
        }
      }
    }

    if (this.clipName) {
      const clip = CLIPS[this.clipName];
      target = this.sampleClip(clip, this.clipT);
      rate = 34; // keyframes already carry the easing; follow them tightly
    } else if (this.isGuarding) {
      target = { ...GUARD };
      const brace = Math.sin(this.idlePhase * 9) * 0.015;
      target.by += brace;
    } else {
      target = { ...STANCE };
      const mag = Math.min(1, Math.hypot(this.moveFwd, this.moveSide));

      // bouncing boxer idle
      const bounce = Math.sin(this.idlePhase * 6.5);
      target.by += bounce * 0.025 * (1 - mag * 0.5);
      target.lkx += bounce * 0.07;
      target.rkx -= bounce * 0.07;
      target.lex += Math.sin(this.idlePhase * 3.1) * 0.06;
      target.rex += Math.sin(this.idlePhase * 3.1 + 1) * 0.06;

      if (mag > 0.05) {
        this.locoPhase += delta * (8 + mag * 3);
        const sw = Math.sin(this.locoPhase);
        const cw = Math.cos(this.locoPhase);
        // shuffle: feet swap, knees lift on the forward swing
        target.llx += sw * 0.5 * mag;
        target.rlx -= sw * 0.5 * mag;
        target.lkx += Math.max(0, -cw) * 0.7 * mag;
        target.rkx += Math.max(0, cw) * 0.7 * mag;
        target.llz += this.moveSide * 0.12 * mag;
        target.rlz += this.moveSide * 0.12 * mag;
        target.ux += this.moveFwd * -0.06;
        target.uz += -this.moveSide * 0.12;
        target.bz += this.moveFwd * 0.03;
        target.by += Math.abs(Math.sin(this.locoPhase)) * 0.035 * mag;
      }
    }

    const k = 1 - Math.exp(-rate * delta);
    for (const key of POSE_KEYS) {
      this.pose[key] += (target[key] - this.pose[key]) * k;
    }
    this.applyPose(this.pose);
  }

  public setSittingPose(sitting: boolean) {
    this.isSitting = sitting;
    if (sitting) {
      this.resetJoints();
      this.leftLegGroup.rotation.set(-Math.PI / 2, 0, 0);
      this.rightLegGroup.rotation.set(-Math.PI / 2, 0, 0);
      this.leftShin.rotation.set(Math.PI / 2, 0, 0);
      this.rightShin.rotation.set(Math.PI / 2, 0, 0);
      this.leftArmGroup.rotation.set(-Math.PI / 3, 0, 0);
      this.rightArmGroup.rotation.set(-Math.PI / 3, 0, 0);
      this.leftForearm.rotation.set(-0.5, 0, 0);
      this.rightForearm.rotation.set(-0.5, 0, 0);
      this.torsoGroup.rotation.set(0, 0, 0);
      this.torsoGroup.position.set(0, 0.85, 0);
      this.headGroup.rotation.set(0, 0, 0);
      this.headGroup.position.set(0, 1.48, 0);
      this.group.position.y = 0.2;
    } else {
      this.walkTime = 0;
      this.resetJoints();
      this.torsoGroup.rotation.set(0, 0, 0);
      this.torsoGroup.position.set(0, 0.85, 0);
      this.headGroup.rotation.set(0, 0, 0);
      this.headGroup.position.set(0, 1.48, 0);
      this.group.position.y = 0;
      this.isGuarding = false;
      this.clipName = null;
      if (this.combatMode) this.pose = makePose(STANCE);
    }
  }

  public update(delta: number, isMoving: boolean, isSprinting: boolean, isJumping: boolean) {
    if (this.isSitting) return;

    if (this.combatMode) {
      this.updateCombat(delta);
      return;
    }

    // STANDARD LOCOMOTION (Walk, Sprint, Jump, Idle)
    const targetTilt = isSprinting && isMoving ? 0.18 : 0;
    this.upperPivot.rotation.x = THREE.MathUtils.lerp(this.upperPivot.rotation.x, targetTilt, delta * 8);

    if (isJumping) {
      const fwd = isMoving;
      this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, fwd ? -0.65 : -0.55, delta * 12);
      this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, fwd ? 0.55 : 0.45, delta * 12);
      this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, 0.3, delta * 12);
      this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, 0.9, delta * 12);
      this.leftArmGroup.rotation.x = THREE.MathUtils.lerp(this.leftArmGroup.rotation.x, fwd ? -1.2 : -1.4, delta * 12);
      this.rightArmGroup.rotation.x = THREE.MathUtils.lerp(this.rightArmGroup.rotation.x, fwd ? -1.2 : -1.4, delta * 12);
      this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, -0.4, delta * 12);
      this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, -0.4, delta * 12);
    } else if (isMoving) {
      const frequency = isSprinting ? 15 : 9.5;
      const amplitude = isSprinting ? 1.05 : 0.7;
      this.walkTime += delta * frequency;

      const w = this.walkTime;
      const angle = Math.sin(w) * amplitude;

      this.leftLegGroup.rotation.x = angle;
      this.rightLegGroup.rotation.x = -angle;
      this.leftArmGroup.rotation.x = -angle * 0.85;
      this.rightArmGroup.rotation.x = angle * 0.85;

      // Knees fold while a leg swings forward; elbows bend on the forward arm swing
      const kneeAmt = isSprinting ? 1.3 : 0.85;
      this.leftShin.rotation.x = Math.max(0, -Math.cos(w)) * kneeAmt;
      this.rightShin.rotation.x = Math.max(0, Math.cos(w)) * kneeAmt;
      const elbowBase = isSprinting ? -1.0 : -0.3;
      this.leftForearm.rotation.x = elbowBase - Math.max(0, Math.sin(w)) * 0.5;
      this.rightForearm.rotation.x = elbowBase - Math.max(0, -Math.sin(w)) * 0.5;

      this.headGroup.position.y = 1.48 + Math.abs(Math.sin(w * 2)) * 0.04;
    } else {
      this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, 0, delta * 10);
      this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0, delta * 10);
      this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, 0, delta * 10);
      this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, 0, delta * 10);
      this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, -0.12, delta * 10);
      this.rightForearm.rotation.x = THREE.MathUtils.lerp(this.rightForearm.rotation.x, -0.12, delta * 10);

      const breathing = Math.sin(Date.now() * 0.0035);
      this.torsoGroup.position.y = 0.85 + breathing * 0.015;
      this.headGroup.position.y = 1.48 + breathing * 0.02;
      this.leftArmGroup.rotation.x = breathing * 0.06;
      this.rightArmGroup.rotation.x = -breathing * 0.06;
    }
  }
}
