import * as THREE from 'three';
import { VoxelAvatar } from './VoxelAvatar';
import { GameId } from '@/lib/types';

export interface WorldNPC {
  id: string;
  name: string;
  title: string;
  district: string;
  avatar: VoxelAvatar;
  position: THREE.Vector3;
  rotationY: number;
  dialogue: string;
  actionLabel?: string;
  actionGameId?: GameId;
  actionLandmarkId?: string;
  group: THREE.Group;
  nameplate?: THREE.Mesh;
}

export type CitizenRole =
  | 'worker-sweeper'
  | 'worker-delivery'
  | 'worker-tech'
  | 'citizen-stroller'
  | 'citizen-jogger'
  | 'ejected-driver';

interface RoamingCitizen {
  role: CitizenRole;
  avatar: VoxelAvatar;
  propGroup?: THREE.Group;
  position: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
  state: 'walking' | 'working' | 'ejected';
  stateTimer: number;
  ejectVel?: THREE.Vector3;
  phaseOffset: number;
}

const CITIZEN_HOODIE_COLORS = [
  0x38bdf8, 0xf43f5e, 0x10b981, 0xa855f7, 0xec4899, 0x6366f1, 0x14b8a6, 0x64748b,
];
const WORKER_VEST_COLORS = [0xf97316, 0xfacc15, 0x84cc16];
const HAIR_COLORS = [0x18181b, 0x451a03, 0x713f12, 0x27272a, 0x92400e];

export class NPCManager {
  private scene: THREE.Scene;
  public npcs: WorldNPC[] = [];
  public citizens: RoamingCitizen[] = [];
  public maxCitizens = 15; // Reduced to ~70% of 22 for cleaner streets & steadier FPS
  public currentNearbyNpc: WorldNPC | null = null;
  public onNpcProximityChange?: (npc: WorldNPC | null) => void;

  private citizenSpawnTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.initNPCs();
  }

  private initNPCs() {
    const npcConfigs: Array<{
      id: string;
      name: string;
      title: string;
      district: string;
      pos: THREE.Vector3;
      rotY: number;
      dialogue: string;
      actionLabel?: string;
      actionGameId?: GameId;
      actionLandmarkId?: string;
      avatarConfig: {
        hoodieColor: number;
        pantsColor: number;
        hairColor: number;
        headphoneColor: number;
      };
    }> = [
      {
        id: 'guide-elena',
        name: 'Elena',
        title: 'City Plaza Guide',
        district: 'Central Town Square',
        pos: new THREE.Vector3(12.0, 0, -4.0),
        rotY: -Math.PI / 3,
        dialogue:
          'Welcome to the city! Drive north to reach the Colosseum, or hijack any passing car on the road with [F]!',
        avatarConfig: {
          hoodieColor: 0x06b6d4,
          pantsColor: 0x1e293b,
          hairColor: 0x451a03,
          headphoneColor: 0xf43f5e,
        },
      },
      {
        id: 'coach-tyson',
        name: 'Coach Tyson',
        title: 'Championship Trainer',
        district: 'WrestleColosseum',
        pos: new THREE.Vector3(4.5, 0, -73.0),
        rotY: -Math.PI / 4,
        dialogue:
          'Step inside the WrestleColosseum! Heavy jabs, dropkicks, and finisher slams await you in the 3D ring.',
        actionLabel: 'Enter WWE Colosseum',
        actionGameId: 'wwe-fighters',
        avatarConfig: {
          hoodieColor: 0xef4444,
          pantsColor: 0x0f172a,
          hairColor: 0x18181b,
          headphoneColor: 0xf59e0b,
        },
      },
      {
        id: 'arcade-neo',
        name: 'Neo',
        title: 'Arcade Champion',
        district: 'Cyber Arcade',
        pos: new THREE.Vector3(-63.0, 0, -35.0),
        rotY: Math.PI / 2,
        dialogue:
          'Think you can beat the tactical AI in 3D Tic-Tac-Toe? Step inside to put your skills to the test!',
        actionLabel: 'Enter Cyber Arcade',
        actionGameId: 'tictactoe-3d',
        avatarConfig: {
          hoodieColor: 0x3b82f6,
          pantsColor: 0x0284c7,
          hairColor: 0x713f12,
          headphoneColor: 0x00f0ff,
        },
      },
      {
        id: 'connect-clara',
        name: 'Clara',
        title: 'Tactics Specialist',
        district: 'Connect 4 Pavilion',
        pos: new THREE.Vector3(63.0, 0, -35.0),
        rotY: -Math.PI / 2,
        dialogue:
          'Connect 4 with full 3D gravity-dropping checkers! Block the AI before it forms a winning line.',
        actionLabel: 'Enter Connect 4',
        actionGameId: 'connect4-3d',
        avatarConfig: {
          hoodieColor: 0xec4899,
          pantsColor: 0x1e1b4b,
          hairColor: 0x27272a,
          headphoneColor: 0xfacc15,
        },
      },
      {
        id: 'grandmaster-anish',
        name: 'Grandmaster Anish',
        title: 'Chess Master',
        district: 'Grand Chess Pavilion',
        pos: new THREE.Vector3(-79.0, 0, 61.0),
        rotY: Math.PI,
        dialogue:
          'Patience and foresight win championships! Play full 3D Chess against AI, 2P local, or invite a friend online.',
        actionLabel: 'Play 3D Chess [E]',
        actionGameId: 'chess-3d',
        avatarConfig: {
          hoodieColor: 0xf59e0b,
          pantsColor: 0x1e293b,
          hairColor: 0x09090b,
          headphoneColor: 0xa855f7,
        },
      },
      {
        id: 'leo-billiards',
        name: 'Leo',
        title: 'Bowling Pro',
        district: 'East Boardwalk',
        pos: new THREE.Vector3(152.0, 0, 71.0),
        rotY: Math.PI,
        dialogue:
          'Step onto the hardwood lanes! Curve your spin hook for a 10-frame Strike or Spare streak.',
        actionLabel: 'Play Bowling [E]',
        actionGameId: 'bowling',
        avatarConfig: {
          hoodieColor: 0x8b5cf6,
          pantsColor: 0x0f172a,
          hairColor: 0x3f3f46,
          headphoneColor: 0x10b981,
        },
      },
      {
        id: 'darts-rex',
        name: 'Rex',
        title: 'Bullseye Pro',
        district: 'Darts 501 Club',
        pos: new THREE.Vector3(-15.0, 0, 117.0),
        rotY: Math.PI,
        dialogue: 'Step up to the oche! Nail Triple-20s and Bulls to hit zero first in 501.',
        actionLabel: 'Play Darts 501 [E]',
        actionGameId: 'darts-501',
        avatarConfig: {
          hoodieColor: 0xf43f5e,
          pantsColor: 0x0f172a,
          hairColor: 0x18181b,
          headphoneColor: 0xfacc15,
        },
      },
      {
        id: 'golf-hana',
        name: 'Hana',
        title: 'Course Caddy',
        district: 'Mini Golf Greens',
        pos: new THREE.Vector3(114.0, 0, -149.0),
        rotY: Math.PI,
        dialogue: 'Test your short game across 3 Neon Putting Greens—bank walls and bumper shots await!',
        actionLabel: 'Play Mini Golf [E]',
        actionGameId: 'mini-golf',
        avatarConfig: {
          hoodieColor: 0x22c55e,
          pantsColor: 0xf8fafc,
          hairColor: 0x713f12,
          headphoneColor: 0x38bdf8,
        },
      },
      {
        id: 'ping-kai',
        name: 'Kai',
        title: 'Spin Specialist',
        district: 'Smash Arena',
        pos: new THREE.Vector3(-149.0, 0, 115.0),
        rotY: Math.PI / 2,
        dialogue: 'Quick reflexes win sets! Slice angles across the Table Tennis table up to 11 points.',
        actionLabel: 'Play Table Tennis [E]',
        actionGameId: 'table-tennis',
        avatarConfig: {
          hoodieColor: 0x0ea5e9,
          pantsColor: 0x1e293b,
          hairColor: 0x09090b,
          headphoneColor: 0xf97316,
        },
      },
      {
        id: 'pool-shane',
        name: 'Shane',
        title: 'Billiards Shark',
        district: '8-Ball Club',
        pos: new THREE.Vector3(-12.0, 0, -144.0),
        rotY: Math.PI,
        dialogue: 'Break the 15-ball rack and sink the 8-Ball vs AI, 2P local, or online!',
        actionLabel: 'Play 8-Ball Pool [E]',
        actionGameId: 'pool-8ball',
        avatarConfig: {
          hoodieColor: 0x059669,
          pantsColor: 0x0f172a,
          hairColor: 0x451a03,
          headphoneColor: 0xe2e8f0,
        },
      },
      {
        id: 'hockey-zane',
        name: 'Zane',
        title: 'Rink Captain',
        district: 'Air Hockey Lounge',
        pos: new THREE.Vector3(146.0, 0, -75.0),
        rotY: -Math.PI / 2,
        dialogue: 'Fast neon pucks and goalie AI—first to 7 goals takes the trophy!',
        actionLabel: 'Play Air Hockey [E]',
        actionGameId: 'air-hockey',
        avatarConfig: {
          hoodieColor: 0x38bdf8,
          pantsColor: 0x0f172a,
          hairColor: 0x27272a,
          headphoneColor: 0xf43f5e,
        },
      },
      {
        id: 'stack-mira',
        name: 'Mira',
        title: 'Skyline Architect',
        district: 'Tower Stacker',
        pos: new THREE.Vector3(-146.0, 0, -75.0),
        rotY: Math.PI / 2,
        dialogue: 'Slice, snap, and stack high-speed 3D blocks toward the clouds!',
        actionLabel: 'Play Tower Stacker [E]',
        actionGameId: 'tower-stacker',
        avatarConfig: {
          hoodieColor: 0x10b981,
          pantsColor: 0x1e293b,
          hairColor: 0x713f12,
          headphoneColor: 0xfacc15,
        },
      },
      // District Civic Landmark NPCs spread across all city quarters
      {
        id: 'doctor-maya',
        name: 'Dr. Maya',
        title: 'Chief Medical Officer',
        district: 'IRAYA General Hospital',
        pos: new THREE.Vector3(-64.5, 0, 18.8),
        rotY: 0,
        dialogue:
          'Need medical care after sparring with AI rivals? Step up to the Hospital entrance or press [E] for full recovery.',
        actionLabel: 'Heal at Hospital [E]',
        actionLandmarkId: 'city-hospital',
        avatarConfig: {
          hoodieColor: 0xf8fafc,
          pantsColor: 0x0284c7,
          hairColor: 0x18181b,
          headphoneColor: 0xef4444,
        },
      },
      {
        id: 'mechanic-rocco',
        name: 'Rocco',
        title: 'Master Auto Tuner',
        district: 'Turbo Customs Garage',
        pos: new THREE.Vector3(219.8, 0, 104.5),
        rotY: -Math.PI / 2,
        dialogue:
          'Bring any ride to Turbo Customs! Swap between all 7 performance cars or apply custom metallic paint & neon underglow.',
        actionLabel: 'Open Turbo Customs [E]',
        actionLandmarkId: 'auto-garage',
        avatarConfig: {
          hoodieColor: 0xf97316,
          pantsColor: 0x18181b,
          hairColor: 0x451a03,
          headphoneColor: 0xfacc15,
        },
      },
      {
        id: 'barista-sam',
        name: 'Sam',
        title: 'Head Barista',
        district: 'Metro Roast Café',
        pos: new THREE.Vector3(-56.8, 0, 125.0),
        rotY: Math.PI / 2,
        dialogue:
          'Fresh espresso keeps you sprinting faster through the city! Grab a cup for an instant stamina & HP boost.',
        actionLabel: 'Drink Espresso Boost [E]',
        actionLandmarkId: 'metro-cafe',
        avatarConfig: {
          hoodieColor: 0x92400e,
          pantsColor: 0x1e293b,
          hairColor: 0x713f12,
          headphoneColor: 0xf59e0b,
        },
      },
      {
        id: 'tech-bolt',
        name: 'Volt',
        title: 'EV Supercharger Tech',
        district: 'HyperCharge Fuel & EV',
        pos: new THREE.Vector3(21.8, 0, 245.0),
        rotY: Math.PI / 2,
        dialogue:
          'Pull your car under our HyperCharge canopy to top up 100% Nitro Boost and tune up your drift score!',
        actionLabel: 'Refill Nitro 100% [E]',
        actionLandmarkId: 'fuel-station',
        avatarConfig: {
          hoodieColor: 0x06b6d4,
          pantsColor: 0x0f172a,
          hairColor: 0x27272a,
          headphoneColor: 0x38bdf8,
        },
      },
      {
        id: 'officer-vega',
        name: 'Capt. Vega',
        title: 'Precinct Commander',
        district: 'Central Police HQ',
        pos: new THREE.Vector3(59.8, 0, -162.0),
        rotY: -Math.PI / 2,
        dialogue:
          'Keep an eye on the speed limit around Downtown intersections — traffic signals cycle every 20 seconds!',
        avatarConfig: {
          hoodieColor: 0x1d4ed8,
          pantsColor: 0x0f172a,
          hairColor: 0x18181b,
          headphoneColor: 0x60a5fa,
        },
      },
      {
        id: 'chief-blaze',
        name: 'Chief Blaze',
        title: 'Fire Battalion Chief',
        district: 'Engine 04 Firehouse',
        pos: new THREE.Vector3(-154.0, 0, 80.2),
        rotY: 0,
        dialogue:
          'Engine 04 covers the West Quarter and Industrial Boulevard. Drive safe around the Ring curves!',
        avatarConfig: {
          hoodieColor: 0xdc2626,
          pantsColor: 0x1e293b,
          hairColor: 0x451a03,
          headphoneColor: 0xfacc15,
        },
      },
      {
        id: 'principal-priya',
        name: 'Principal Priya',
        title: 'High School Dean',
        district: 'IRAYA High School',
        pos: new THREE.Vector3(-153.8, 0, 10.0),
        rotY: Math.PI / 2,
        dialogue:
          'IRAYA High School sits right beside West Avenue — head south to check out the Firehouse or east to Downtown.',
        avatarConfig: {
          hoodieColor: 0xd97706,
          pantsColor: 0x334155,
          hairColor: 0x09090b,
          headphoneColor: 0xfef3c7,
        },
      },
      {
        id: 'grocer-nia',
        name: 'Nia',
        title: 'FreshMart Manager',
        district: 'FreshMart Supermarket',
        pos: new THREE.Vector3(20.2, 0, 152.0),
        rotY: Math.PI / 2,
        dialogue:
          'Just across from the Scenic Avenue garage cars! Stocked up and open 24 hours across from Harbor Greens.',
        avatarConfig: {
          hoodieColor: 0x16a34a,
          pantsColor: 0x1e293b,
          hairColor: 0x713f12,
          headphoneColor: 0x4ade80,
        },
      },
    ];

    npcConfigs.forEach((cfg) => {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);
      group.rotation.y = cfg.rotY;

      const avatar = new VoxelAvatar(cfg.avatarConfig);
      group.add(avatar.group);

      const nameplate = this.createNameplate(cfg.name, cfg.title);
      nameplate.position.set(0, 2.15, 0);
      group.add(nameplate);

      const ringGeo = new THREE.RingGeometry(0.5, 0.65, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: cfg.avatarConfig.hoodieColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.7,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(ring);

      this.scene.add(group);

      this.npcs.push({
        id: cfg.id,
        name: cfg.name,
        title: cfg.title,
        district: cfg.district,
        avatar,
        position: cfg.pos,
        rotationY: cfg.rotY,
        dialogue: cfg.dialogue,
        actionLabel: cfg.actionLabel,
        actionGameId: cfg.actionGameId,
        actionLandmarkId: cfg.actionLandmarkId,
        group,
        nameplate,
      });
    });
  }

  /**
   * Slapstick melee strike against roaming dummy citizens or city NPCs:
   * launches citizens backward with a tumble arc before they scramble away!
   */
  public hitNearestDummy(
    playerPos: THREE.Vector3,
    playerYaw: number,
    kind: 'punch' | 'kick'
  ): { hit: boolean; label?: string; reaction?: string; dx?: number; dz?: number } {
    const reach = kind === 'kick' ? 4.0 : 3.4;
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    let bestCitizen: RoamingCitizen | null = null;
    let bestScore = Infinity;

    for (const c of this.citizens) {
      const dx = c.position.x - playerPos.x;
      const dz = c.position.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d > reach) continue;
      const dot = d > 0.05 ? (dx * fwdX + dz * fwdZ) / d : 1;
      const score = d - Math.max(0, dot) * 0.9;
      if (score < bestScore) {
        bestScore = score;
        bestCitizen = c;
      }
    }

    if (bestCitizen) {
      const dx = bestCitizen.position.x - playerPos.x;
      const dz = bestCitizen.position.z - playerPos.z;
      const len = Math.max(0.05, Math.hypot(dx, dz));
      const nx = dx / len;
      const nz = dz / len;

      const knockSpeed = kind === 'kick' ? 8.8 : 5.4;
      bestCitizen.ejectVel = new THREE.Vector3(nx * knockSpeed, 0, nz * knockSpeed);
      bestCitizen.state = 'ejected';
      bestCitizen.stateTimer = kind === 'kick' ? 0.78 : 0.55;
      bestCitizen.role = 'ejected-driver';
      bestCitizen.speed = 5.4;
      bestCitizen.target = new THREE.Vector3(
        bestCitizen.position.x + nx * 36,
        0,
        bestCitizen.position.z + nz * 36
      );
      bestCitizen.avatar.play(kind === 'kick' ? 'hit_heavy' : 'hit', 1.1);

      const reaction =
        kind === 'kick'
          ? '🦵 Booted dummy citizen across the sidewalk!'
          : '🥊 Booped dummy citizen — watch them scatter!';
      return { hit: true, label: bestCitizen.role, reaction, dx, dz };
    }

    // Fallback: playfully poke stationary city NPCs without moving them from their post
    for (const npc of this.npcs) {
      const dx = npc.position.x - playerPos.x;
      const dz = npc.position.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d <= 3.2) {
        npc.avatar.play(kind === 'kick' ? 'hit_heavy' : 'hit', 1.0);
        return {
          hit: true,
          label: npc.name,
          reaction: `${npc.name}: "Hey! Watch the shades! 😅"`,
          dx,
          dz,
        };
      }
    }

    return { hit: false };
  }

  /**
   * Picks a random sidewalk / plaza waypoint near a given anchor position
   */
  private pickSidewalkPoint(near: THREE.Vector3, minDist = 14, maxDist = 72): THREE.Vector3 {
    // Aligned with real street grid corridors (-120, +40, +200)
    const sidewalkX = [-131.5, -108.5, 28.5, 51.5, 188.5, 211.5];
    const sidewalkZ = [-131.5, -108.5, 28.5, 51.5, 188.5, 211.5];

    for (let attempt = 0; attempt < 8; attempt++) {
      const useNS = Math.random() < 0.55;
      let x: number;
      let z: number;
      if (useNS) {
        // Pick nearest N-S sidewalk lines to player
        const candidatesX = sidewalkX.filter((sx) => Math.abs(sx - near.x) < maxDist);
        x =
          candidatesX.length > 0
            ? candidatesX[Math.floor(Math.random() * candidatesX.length)]
            : 28.5;
        z = near.z + (Math.random() * 2 - 1) * maxDist;
      } else {
        const candidatesZ = sidewalkZ.filter((sz) => Math.abs(sz - near.z) < maxDist);
        z =
          candidatesZ.length > 0
            ? candidatesZ[Math.floor(Math.random() * candidatesZ.length)]
            : 28.5;
        x = near.x + (Math.random() * 2 - 1) * maxDist;
      }
      const p = new THREE.Vector3(x, 0, z);
      const d = p.distanceTo(near);
      if (d >= minDist && d <= maxDist) return p;
    }

    const side = Math.random() < 0.5 ? 28.5 : 51.5;
    return new THREE.Vector3(side, 0, near.z + (Math.random() * 2 - 1) * 45);
  }

  private spawnRandomCitizen(near: THREE.Vector3) {
    const roles: CitizenRole[] = [
      'worker-sweeper',
      'worker-delivery',
      'worker-tech',
      'citizen-stroller',
      'citizen-stroller',
      'citizen-jogger',
    ];
    const role = roles[Math.floor(Math.random() * roles.length)];
    const isWorker = role.startsWith('worker-');

    const hoodieColor = isWorker
      ? WORKER_VEST_COLORS[Math.floor(Math.random() * WORKER_VEST_COLORS.length)]
      : CITIZEN_HOODIE_COLORS[Math.floor(Math.random() * CITIZEN_HOODIE_COLORS.length)];

    const avatar = new VoxelAvatar({
      hoodieColor,
      pantsColor: isWorker ? 0x1e293b : 0x0f172a,
      hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      headphoneColor: isWorker ? 0xfacc15 : 0x38bdf8,
    });

    // Attach role-specific work props
    let propGroup: THREE.Group | undefined;
    if (role === 'worker-sweeper') {
      propGroup = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 })
      );
      pole.position.set(0, -0.25, 0.25);
      pole.rotation.x = 0.35;
      const brush = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.1, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 })
      );
      brush.position.set(0, -0.82, 0.45);
      propGroup.add(pole, brush);
      avatar.rightForearm.add(propGroup);
    } else if (role === 'worker-delivery') {
      propGroup = new THREE.Group();
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.32, 0.36),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 })
      );
      crate.position.set(0, 0.95, 0.36);
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.43, 0.06, 0.37),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      tape.position.copy(crate.position);
      propGroup.add(crate, tape);
      avatar.torsoGroup.add(propGroup);
      // Wait: torsoGroup is at y=0.85, so local y=0.1 is chest height
      crate.position.set(0, 0.05, 0.34);
      tape.position.set(0, 0.05, 0.34);
    } else if (role === 'worker-tech') {
      propGroup = new THREE.Group();
      const tablet = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.03, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff })
      );
      tablet.position.set(0, -0.32, 0.14);
      propGroup.add(tablet);
      avatar.leftForearm.add(propGroup);
    }

    const pos = this.pickSidewalkPoint(near, 16, 78);
    const target = this.pickSidewalkPoint(pos, 10, 40);
    avatar.group.position.copy(pos);
    this.scene.add(avatar.group);

    const speed =
      role === 'citizen-jogger'
        ? 4.6
        : role === 'worker-delivery'
        ? 2.8
        : 1.7 + Math.random() * 0.7;

    this.citizens.push({
      role,
      avatar,
      propGroup,
      position: pos,
      target,
      speed,
      state: 'walking',
      stateTimer: 4 + Math.random() * 6,
      phaseOffset: Math.random() * 10,
    });
  }

  /**
   * Spawns an ejected traffic car driver onto the street with a stumble/flee animation
   */
  public spawnEjectedDriver(avatar: VoxelAvatar, worldPos: THREE.Vector3, carYaw: number) {
    avatar.group.position.copy(worldPos);
    avatar.group.rotation.set(0, carYaw - Math.PI / 2, 0);
    this.scene.add(avatar.group);

    // Eject sideways out of the driver's door (-local X) and then run away
    const ejectDir = new THREE.Vector3(-1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, carYaw);
    const fleeTarget = worldPos.clone().addScaledVector(ejectDir, 18).add(new THREE.Vector3(0, 0, -14));

    this.citizens.push({
      role: 'ejected-driver',
      avatar,
      position: worldPos.clone(),
      target: fleeTarget,
      speed: 5.2,
      state: 'ejected',
      stateTimer: 0.65,
      ejectVel: ejectDir.multiplyScalar(4.8),
      phaseOffset: Math.random() * 10,
    });
  }

  private updateCitizens(delta: number, playerPos: THREE.Vector3, isDriving: boolean) {
    // 1. Recycle distant citizens (> 105m from player)
    for (let i = this.citizens.length - 1; i >= 0; i--) {
      const c = this.citizens[i];
      if (c.position.distanceTo(playerPos) > 105) {
        this.scene.remove(c.avatar.group);
        this.citizens.splice(i, 1);
      }
    }

    // 2. Keep city lively with roaming bots & workers
    this.citizenSpawnTimer -= delta;
    if (this.citizens.length < this.maxCitizens && this.citizenSpawnTimer <= 0) {
      this.citizenSpawnTimer = 0.25;
      this.spawnRandomCitizen(playerPos);
    }

    const now = Date.now() * 0.001;
    const maxAnimDistSq = 65 * 65;

    // 3. Step each citizen
    for (const c of this.citizens) {
      const pDx = c.position.x - playerPos.x;
      const pDz = c.position.z - playerPos.z;
      const nearPlayer = pDx * pDx + pDz * pDz <= maxAnimDistSq;

      if (c.state === 'ejected') {
        c.stateTimer -= delta;
        if (c.ejectVel) {
          c.position.addScaledVector(c.ejectVel, delta);
          c.ejectVel.multiplyScalar(Math.exp(-5.0 * delta));
        }
        // Stumble bounce arc while being pulled out of the car
        const arc = Math.max(0, Math.sin((c.stateTimer / 0.65) * Math.PI)) * 0.45;
        c.avatar.group.position.set(c.position.x, arc, c.position.z);
        c.avatar.update(delta, true, true, arc > 0.12);
        if (c.stateTimer <= 0) {
          c.state = 'walking';
          c.stateTimer = 8.0;
          c.avatar.group.position.y = 0;
        }
        continue;
      }

      if (c.state === 'working') {
        c.stateTimer -= delta;
        if (nearPlayer) {
          c.avatar.update(delta, false, false, false);

          // Custom work animation overlays
          if (c.role === 'worker-sweeper') {
            const sweep = Math.sin(now * 5.0 + c.phaseOffset) * 0.55;
            c.avatar.rightArmGroup.rotation.x = -0.75 + sweep * 0.45;
            c.avatar.rightArmGroup.rotation.z = -0.15 + sweep * 0.25;
            c.avatar.leftArmGroup.rotation.x = -0.6;
            c.avatar.torsoGroup.rotation.y = sweep * 0.22;
          } else if (c.role === 'worker-tech') {
            c.avatar.leftArmGroup.rotation.x = -0.95;
            c.avatar.leftForearm.rotation.x = -0.65;
            c.avatar.headGroup.rotation.x = 0.28 + Math.sin(now * 2.5 + c.phaseOffset) * 0.06;
          }
        }

        if (c.stateTimer <= 0) {
          c.avatar.torsoGroup.rotation.y = 0;
          c.avatar.headGroup.rotation.x = 0;
          c.avatar.rightArmGroup.rotation.z = 0;
          c.state = 'walking';
          c.target = this.pickSidewalkPoint(c.position, 10, 38);
          c.stateTimer = 6 + Math.random() * 6;
        }
        continue;
      }

      // Walking / Jogging state
      const dx = c.target.x - c.position.x;
      const dz = c.target.z - c.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.2) {
        if (c.role === 'worker-sweeper' || c.role === 'worker-tech') {
          c.state = 'working';
          c.stateTimer = 4.5 + Math.random() * 4.5;
          continue;
        } else {
          c.target = this.pickSidewalkPoint(playerPos, 12, 55);
          if (c.role === 'ejected-driver') c.role = 'citizen-stroller';
        }
      }

      // Dodge if player's moving car approaches closely
      const moveX = dx / Math.max(0.01, dist);
      const moveZ = dz / Math.max(0.01, dist);
      let stepSpeed = c.speed;

      if (isDriving) {
        const toBotX = c.position.x - playerPos.x;
        const toBotZ = c.position.z - playerPos.z;
        const carDist = Math.hypot(toBotX, toBotZ);
        if (carDist < 5.5 && carDist > 0.1) {
          c.position.x += (toBotX / carDist) * delta * 4.5;
          c.position.z += (toBotZ / carDist) * delta * 4.5;
          stepSpeed = Math.max(stepSpeed, 4.2);
        }
      }

      c.position.x += moveX * stepSpeed * delta;
      c.position.z += moveZ * stepSpeed * delta;
      c.avatar.group.position.set(c.position.x, 0, c.position.z);

      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - c.avatar.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.avatar.group.rotation.y += diff * Math.min(1, delta * 8);

      const isSprinting = c.role === 'citizen-jogger' || c.role === 'ejected-driver' || stepSpeed > 3.8;
      c.avatar.update(delta, true, isSprinting, false);

      // Delivery worker holds arms up carrying crate
      if (c.role === 'worker-delivery') {
        c.avatar.leftArmGroup.rotation.x = -0.85;
        c.avatar.rightArmGroup.rotation.x = -0.85;
        c.avatar.leftForearm.rotation.x = -0.7;
        c.avatar.rightForearm.rotation.x = -0.7;
      }
    }
  }

  private createNameplate(name: string, title: string): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 80, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 42);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 16px sans-serif';
    ctx.fillText(title, 128, 70);

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(1.6, 0.6);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  public update(delta: number, playerPos: THREE.Vector3, cameraPos: THREE.Vector3, isDriving: boolean = false) {
    let closestNpc: WorldNPC | null = null;
    let minDistance = 5.5;
    const nowBreath = Date.now() * 0.003;

    for (const npc of this.npcs) {
      const dist = playerPos.distanceTo(npc.position);
      // Distance culling: each NPC is ~30 box meshes, so 20 far-away NPCs were ~600 draw calls.
      const visible = dist < 75;
      if (npc.avatar.group.visible !== visible) npc.avatar.group.visible = visible;
      // Only nearby NPCs cast shadows (each caster is drawn again in the shadow pass)
      const casts = dist < 28;
      if (npc.avatar.group.userData.castsShadow !== casts) {
        npc.avatar.group.userData.castsShadow = casts;
        npc.avatar.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = casts; });
      }
      if (dist < 75) {
        if (npc.nameplate) {
          npc.nameplate.lookAt(cameraPos);
        }
        if (dist < minDistance) {
          minDistance = dist;
          closestNpc = npc;

          const dx = playerPos.x - npc.position.x;
          const dz = playerPos.z - npc.position.z;
          const targetAngle = Math.atan2(dx, dz) - npc.rotationY;
          npc.avatar.headGroup.rotation.y = THREE.MathUtils.clamp(targetAngle, -Math.PI / 4, Math.PI / 4);
        } else {
          npc.avatar.headGroup.rotation.y = THREE.MathUtils.lerp(npc.avatar.headGroup.rotation.y, 0, delta * 4);
        }

        npc.avatar.torsoGroup.position.y = 0.85 + Math.sin(nowBreath + npc.position.x) * 0.015;
      }
    }

    if (closestNpc !== this.currentNearbyNpc) {
      this.currentNearbyNpc = closestNpc;
      if (this.onNpcProximityChange) {
        this.onNpcProximityChange(closestNpc);
      }
    }

    this.updateCitizens(delta, playerPos, isDriving);
  }

  public dispose() {
    this.npcs.forEach((npc) => {
      this.scene.remove(npc.group);
    });
    this.npcs = [];
    this.citizens.forEach((c) => {
      this.scene.remove(c.avatar.group);
    });
    this.citizens = [];
  }
}
