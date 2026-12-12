import * as THREE from 'three';
import { BaseGameEngine } from '../GameEngine';
import { VoxelAvatar, COMBAT_CLIP_INFO } from '../world/VoxelAvatar';
import { soundEngine } from '@/lib/soundEngine';
import { GameMode, AIDifficulty } from '@/lib/types';
import type { NetSession } from '@/lib/netplay';

export type MatchPhase = 'lobby' | 'countdown' | 'fight' | 'over';
export type AttackKind = 'punch' | 'kick' | 'finisher';

export interface CombatStatus {
  p1Health: number;
  p2Health: number;
  p1Energy: number;
  p2Energy: number;
  winner: 'Player 1' | 'Player 2' | null;
  mode: GameMode;
  p1Action: string;
  p2Action: string;
  phase: MatchPhase;
  countdown: number;
  /** which fighter this screen controls (0 = both / local) */
  youAre: 0 | 1 | 2;
  difficulty: AIDifficulty;
  combo: number;
}

const RING_LIMIT = 3.5; // fighters stay inside the ropes
const MIN_GAP = 1.05; // fighters can't walk through each other
const MOVE_SPEED = 3.3;
const FLOOR_Y = 0.8;

const REACH: Record<string, number> = { jab: 2.3, cross: 2.5, uppercut: 2.6, kick: 2.9 };
const DAMAGE: Record<string, number> = { jab: 6, cross: 10, uppercut: 14, kick: 14 };
const ENERGY_GAIN: Record<string, number> = { jab: 11, cross: 15, uppercut: 20, kick: 22 };
const KNOCKBACK: Record<string, number> = { jab: 0.45, cross: 0.95, uppercut: 1.5, kick: 1.4 };
const ATTACK_CLIPS = new Set(['jab', 'cross', 'uppercut', 'kick']);

const AI_PROFILE: Record<AIDifficulty, { react: number; aggression: number; guard: number; speed: number }> = {
  easy: { react: 1.1, aggression: 0.35, guard: 0.12, speed: 0.7 },
  medium: { react: 0.65, aggression: 0.55, guard: 0.38, speed: 0.88 },
  hard: { react: 0.34, aggression: 0.85, guard: 0.7, speed: 1.0 },
};

export class Fighter {
  public health = 100;
  public energy = 0;
  public guarding = false;
  public wantGuard = false;
  public stun = 0;
  public action = 'Ready';
  /** desired world-space movement (unit length or zero) */
  public input = new THREE.Vector2();
  public knock = new THREE.Vector3();
  public lastJabAt = -99;
  public lastWasJab = false;
  public comboStep = 0;
  public attackSeq = 0;
  public animFwd = 0;
  public animSide = 0;
  // AI scratch state
  public ai = { timer: 0.8, guardHold: 0, seenSeq: 0, strafe: 1, strafeTimer: 0 };
  // Guest-side interpolation target
  public netTarget = new THREE.Vector3();

  constructor(public readonly id: 1 | 2, public readonly avatar: VoxelAvatar) {}

  public get pos(): THREE.Vector3 {
    return this.avatar.group.position;
  }
}

interface Pending {
  t: number;
  fn: () => void;
}

interface Spark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
}

export class WWEFighter3D extends BaseGameEngine {
  public fighters!: [Fighter, Fighter];

  public mode: GameMode = 'vs-ai';
  public difficulty: AIDifficulty = 'medium';
  public phase: MatchPhase = 'lobby';
  public winner: 'Player 1' | 'Player 2' | null = null;
  public onCombatUpdate?: (status: CombatStatus) => void;

  private countdownT = 0;
  private lastCountdownShown = -1;
  private elapsed = 0;
  private comboAutoApproachUntil = 0;
  private pending: Pending[] = [];
  private hitStop = 0;
  private shake = 0;
  private sparks: Spark[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  private comboCount = 0;
  private comboTimer = 0;

  // Input
  private keys = new Set<string>();
  private touchMove = new THREE.Vector2();
  private touchGuard = false;
  private focus = new THREE.Vector3(0, 1.4, 0);

  // Networking
  private net: NetSession | null = null;
  private netRole: 'host' | 'guest' | null = null;
  private snapTimer = 0;
  private inputTimer = 0;
  private lastSentInput = { x: 0, z: 0, g: false };
  private lastPhaseSeen: MatchPhase = 'lobby';

  constructor() {
    super();
    this.spherical.radius = 10.5;
    this.spherical.theta = Math.PI / 4;
    this.spherical.phi = Math.PI / 3.1;
    this.minRadius = 6;
    this.maxRadius = 18;
  }

  /* ------------------------------------------------------------------ setup */

  protected setupGame() {
    this.setCameraTarget(0, 1.4, 0);
    this.buildArena();
    this.spawnFighters();
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.notifyStatus();
  }

  private buildArena() {
    // Dark arena floor + skirt so the ring doesn't float in the void
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(40, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.95 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.7, 9.2),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 })
    );
    apron.position.y = 0.35;
    this.scene.add(apron);

    // Canvas mat
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.2 })
    );
    mat.position.y = 0.7;
    mat.receiveShadow = true;
    this.scene.add(mat);

    // Centre decal
    const decal = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.6, 40),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = FLOOR_Y + 0.01;
    this.scene.add(decal);

    // Posts, turnbuckle pads
    const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.8, 16);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.4 });
    const corners: [number, number][] = [[-3.9, -3.9], [3.9, -3.9], [3.9, 3.9], [-3.9, 3.9]];
    corners.forEach(([px, pz], idx) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, FLOOR_Y + 1.4, pz);
      post.castShadow = true;
      this.scene.add(post);
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.5, 0.35),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x00f0ff : 0xf43f5e, roughness: 0.4 })
      );
      pad.position.set(px * 0.97, FLOOR_Y + 1.25, pz * 0.97);
      this.scene.add(pad);
    });

    // Real thick ropes (3 rows x 4 sides)
    const ropeGeo = new THREE.CylinderGeometry(0.045, 0.045, 7.8, 8);
    const ropeColors = [0xf43f5e, 0xffffff, 0xf43f5e];
    [0.55, 1.05, 1.55].forEach((h, row) => {
      const ropeMat = new THREE.MeshStandardMaterial({ color: ropeColors[row], roughness: 0.5 });
      for (let side = 0; side < 4; side++) {
        const rope = new THREE.Mesh(ropeGeo, ropeMat);
        const ang = (side * Math.PI) / 2;
        rope.position.set(Math.sin(ang) * 3.9, FLOOR_Y + h, Math.cos(ang) * 3.9);
        rope.rotation.z = side % 2 === 0 ? Math.PI / 2 : 0;
        rope.rotation.x = side % 2 === 0 ? 0 : Math.PI / 2;
        this.scene.add(rope);
      }
    });

    // Arena spotlights for drama
    const redSpot = new THREE.SpotLight(0xf43f5e, 90, 40, Math.PI / 6, 0.5);
    redSpot.position.set(-9, 14, 6);
    redSpot.target.position.set(0, 1, 0);
    const blueSpot = new THREE.SpotLight(0x38bdf8, 90, 40, Math.PI / 6, 0.5);
    blueSpot.position.set(9, 14, -6);
    blueSpot.target.position.set(0, 1, 0);
    this.scene.add(redSpot, redSpot.target, blueSpot, blueSpot.target);
  }

  private spawnFighters() {
    const a1 = new VoxelAvatar({
      skinColor: 0xffdbac, hoodieColor: 0x00f0ff, pantsColor: 0x0284c7, hairColor: 0x1e293b, headphoneColor: 0x00f0ff,
    });
    const a2 = new VoxelAvatar({
      skinColor: 0xfcd34d, hoodieColor: 0xf43f5e, pantsColor: 0x991b1b, hairColor: 0x451a03, headphoneColor: 0xfbbf24,
    });
    [a1, a2].forEach((a) => {
      a.setCombatMode(true);
      this.scene.add(a.group);
    });
    this.fighters = [new Fighter(1, a1), new Fighter(2, a2)];
    this.placeFighters();
  }

  private placeFighters() {
    const [f1, f2] = this.fighters;
    f1.pos.set(-1.6, FLOOR_Y, 0);
    f2.pos.set(1.6, FLOOR_Y, 0);
    f1.avatar.group.rotation.y = Math.PI / 2;
    f2.avatar.group.rotation.y = -Math.PI / 2;
    f1.netTarget.copy(f1.pos);
    f2.netTarget.copy(f2.pos);
  }

  /* ------------------------------------------------------------ match flow */

  /** Start a local match (vs AI or two players on one keyboard) */
  public startMatch(mode: 'vs-ai' | 'pass-and-play', difficulty: AIDifficulty = 'medium') {
    this.detachNet();
    this.mode = mode;
    this.difficulty = difficulty;
    this.resetMatchState();
    this.beginCountdown();
  }

  /** Start an online match; `host` simulates, `guest` mirrors the host */
  public startOnline(session: NetSession) {
    this.detachNet();
    this.net = session;
    this.netRole = session.role;
    this.mode = 'online';
    session.onMessage = (m) => this.handleNetMessage(m);
    this.resetMatchState();
    if (this.netRole === 'host') {
      this.beginCountdown();
      session.send({ t: 'reset' });
    } else {
      this.phase = 'lobby';
      this.notifyStatus();
    }
  }

  public get youAre(): 0 | 1 | 2 {
    if (this.mode !== 'online') return 0;
    return this.netRole === 'host' ? 1 : 2;
  }

  private detachNet() {
    if (this.net) this.net.onMessage = undefined;
    this.net = null;
    this.netRole = null;
  }

  private resetMatchState() {
    this.pending = [];
    this.hitStop = 0;
    this.shake = 0;
    this.comboCount = 0;
    this.winner = null;
    this.phase = 'lobby';
    this.touchGuard = false;
    this.keys.clear();
    this.touchMove.set(0, 0);
    this.fighters.forEach((f) => {
      f.health = 100;
      f.energy = 0;
      f.guarding = false;
      f.wantGuard = false;
      f.stun = 0;
      f.action = 'Ready';
      f.input.set(0, 0);
      f.knock.set(0, 0, 0);
      f.lastWasJab = false;
      f.attackSeq = 0;
      f.ai = { timer: 1.4, guardHold: 0, seenSeq: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeTimer: 0 };
      f.avatar.clearClip();
      f.avatar.setCombatMode(true);
    });
    this.placeFighters();
  }

  private beginCountdown() {
    this.phase = 'countdown';
    this.countdownT = 3.0;
    this.lastCountdownShown = -1;
    this.fighters.forEach((f) => f.avatar.play('taunt', 1.1));
    this.notifyStatus();
  }

  public reset() {
    if (this.phase === 'lobby' && this.mode !== 'online') return;
    if (this.netRole === 'guest') {
      this.net?.send({ t: 'rematch' });
      return;
    }
    this.resetMatchState();
    this.beginCountdown();
    this.net?.send({ t: 'reset' });
  }

  /** Back to the mode picker */
  public toLobby() {
    this.detachNet();
    this.mode = 'vs-ai';
    this.resetMatchState();
    this.notifyStatus();
  }

  /* ------------------------------------------------------------- inputs */

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    this.keys.add(e.code);

    if (this.phase !== 'fight') return;
    const local = this.localFighterFor(1);
    if (e.code === 'KeyJ') this.localAttack('punch', local);
    else if (e.code === 'KeyK') this.localAttack('kick', local);
    else if (e.code === 'Space') this.localAttack('finisher', local);

    if (this.mode === 'pass-and-play') {
      if (e.code === 'Numpad1' || e.code === 'Comma') this.localAttack('punch', 2);
      else if (e.code === 'Numpad2' || e.code === 'Period') this.localAttack('kick', 2);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.localAttack('finisher', 2);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  /** Which fighter the primary (WASD) controls drive on this machine */
  private localFighterFor(slot: 1 | 2): 1 | 2 {
    if (this.mode === 'online') return this.netRole === 'guest' ? 2 : 1;
    return slot;
  }

  /** Attack triggered by this machine's player (keyboard, touch buttons) */
  public localAttack(kind: AttackKind, who: 1 | 2 = this.localFighterFor(1)) {
    if (this.phase !== 'fight') return;
    if (this.netRole === 'guest') {
      this.net?.send({ t: 'atk', k: kind });
      return;
    }
    this.tryAttack(this.fighters[who - 1], kind);
  }

  public setTouchGuard(on: boolean) {
    this.touchGuard = on;
  }

  /** On-screen pad: x = screen right, z = screen "up/away" */
  public setTouchMove(x: number, z: number) {
    this.touchMove.set(x, z);
  }

  /**
   * High-level MCP/Agent combat combo: closes distance to opponent if needed
   * and chains timed strikes (punch -> punch -> kick / finisher).
   */
  public executeComboAttack(sequence?: AttackKind[]): { started: boolean; sequence: AttackKind[]; message: string } {
    if (this.phase !== 'fight') {
      return { started: false, sequence: [], message: `Cannot combo in phase '${this.phase}'` };
    }
    const f1 = this.fighters[0];
    const f2 = this.fighters[1];
    const steps: AttackKind[] =
      sequence && sequence.length > 0
        ? sequence.slice(0, 4)
        : f1.energy >= 100
        ? ['finisher']
        : ['punch', 'punch', 'kick'];

    const dist = f1.pos.distanceTo(f2.pos);
    const approachDelay = dist > 2.25 ? Math.min(0.65, (dist - 1.85) / MOVE_SPEED) : 0;
    if (approachDelay > 0) {
      this.comboAutoApproachUntil = this.elapsed + approachDelay + 0.15;
    }

    steps.forEach((move, idx) => {
      const delay = approachDelay + idx * 0.26;
      this.schedule(delay, () => {
        if (this.phase !== 'fight') return;
        const kind: AttackKind = move === 'finisher' && f1.energy < 100 ? 'kick' : move;
        this.localAttack(kind, 1);
      });
    });

    return {
      started: true,
      sequence: steps,
      message: `Executing WWE combo [${steps.join(' -> ')}]`,
    };
  }

  /** Camera-relative movement vector in world space from raw axes (right, forward) */
  private cameraRelative(right: number, forward: number): THREE.Vector2 {
    const fwd = new THREE.Vector2(this.target.x - this.camera.position.x, this.target.z - this.camera.position.z);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, -1);
    fwd.normalize();
    const rgt = new THREE.Vector2(-fwd.y, fwd.x);
    const out = new THREE.Vector2().addScaledVector(rgt, right).addScaledVector(fwd, forward);
    if (out.lengthSq() > 1) out.normalize();
    return out;
  }

  private readKeyAxes(left: string[], right: string[], up: string[], down: string[]): [number, number] {
    const has = (codes: string[]) => codes.some((c) => this.keys.has(c));
    return [(has(right) ? 1 : 0) - (has(left) ? 1 : 0), (has(up) ? 1 : 0) - (has(down) ? 1 : 0)];
  }

  private pollLocalInput() {
    const [f1, f2] = this.fighters;
    const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

    if (this.mode === 'pass-and-play') {
      // Two players, one keyboard: WASD vs arrow keys
      const [wx, wz] = this.readKeyAxes(['KeyA'], ['KeyD'], ['KeyW'], ['KeyS']);
      const [cx, cz] = this.readKeyAxes(['ArrowLeft'], ['ArrowRight'], ['ArrowUp'], ['ArrowDown']);
      f1.input.copy(this.cameraRelative(clamp1(wx + this.touchMove.x), clamp1(wz + this.touchMove.y)));
      f1.wantGuard = this.keys.has('KeyL') || this.touchGuard;
      f2.input.copy(this.cameraRelative(cx, cz));
      f2.wantGuard = this.keys.has('Numpad3') || this.keys.has('Slash');
      return;
    }

    // vs AI and online host: WASD or arrows drive Player 1
    const [wx, wz] = this.readKeyAxes(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    if (this.elapsed < this.comboAutoApproachUntil && wx === 0 && wz === 0 && this.touchMove.lengthSq() < 0.01) {
      const toFoe = new THREE.Vector2(f2.pos.x - f1.pos.x, f2.pos.z - f1.pos.z);
      if (toFoe.length() > 1.75) {
        f1.input.copy(toFoe.normalize());
      } else {
        f1.input.set(0, 0);
      }
    } else {
      f1.input.copy(this.cameraRelative(clamp1(wx + this.touchMove.x), clamp1(wz + this.touchMove.y)));
    }
    f1.wantGuard = this.keys.has('KeyL') || this.touchGuard;
    // (the online guest's controls arrive over the network - see handleNetMessage)
  }

  /* ------------------------------------------------------- combat actions */

  private other(f: Fighter): Fighter {
    return f.id === 1 ? this.fighters[1] : this.fighters[0];
  }

  private canAct(f: Fighter): boolean {
    return this.phase === 'fight' && f.stun <= 0 && !f.avatar.isDown && f.health > 0;
  }

  private canChain(f: Fighter): boolean {
    const a = f.avatar;
    if (!a.isBusy) return true;
    const clip = a.currentClip;
    if (clip && ATTACK_CLIPS.has(clip)) {
      return a.clipTime > COMBAT_CLIP_INFO[clip].impact + 0.07;
    }
    return false;
  }

  private schedule(delay: number, fn: () => void) {
    this.pending.push({ t: delay, fn });
  }

  /** Plays a clip and mirrors it to the remote player */
  private playClip(f: Fighter, name: string, speed = 1) {
    f.avatar.play(name, speed);
    this.net?.send({ t: 'clip', id: f.id, n: name, s: speed });
    if (name === 'kick') {
      soundEngine.playTehelkaKick();
    } else if (name === 'jab' || name === 'cross' || name === 'uppercut') {
      soundEngine.playPunchWhoosh();
    }
  }

  public tryAttack(f: Fighter, kind: AttackKind): boolean {
    if (!this.canAct(f) || f.guarding || !this.canChain(f)) return false;
    const foe = this.other(f);
    const dist = f.pos.distanceTo(foe.pos);

    if (kind === 'finisher') {
      if (f.energy < 100) {
        f.action = 'Charge your finisher first!';
        this.notifyStatus();
        return false;
      }
      if (dist > 3.4 || !this.canAct(foe) || foe.avatar.isBusy) {
        f.action = 'Get closer for the SLAM!';
        this.notifyStatus();
        return false;
      }
      this.startFinisher(f, foe);
      return true;
    }

    let clip: 'jab' | 'cross' | 'uppercut' | 'kick';
    if (kind === 'kick') {
      clip = 'kick';
      f.lastWasJab = false;
      f.comboStep = 0;
    } else if (f.comboStep === 2 && this.elapsed - f.lastJabAt < 1.0) {
      clip = 'uppercut';
      f.lastWasJab = false;
      f.comboStep = 0;
    } else if (f.lastWasJab && this.elapsed - f.lastJabAt < 1.0) {
      clip = 'cross';
      f.lastWasJab = false;
      f.comboStep = 2;
      f.lastJabAt = this.elapsed;
    } else {
      clip = 'jab';
      f.lastWasJab = true;
      f.comboStep = 1;
      f.lastJabAt = this.elapsed;
    }

    f.attackSeq++;
    f.action =
      clip === 'jab'
        ? 'Jab!'
        : clip === 'cross'
        ? 'Power Cross!'
        : clip === 'uppercut'
        ? 'Sky Uppercut!'
        : 'Roundhouse Kick!';
    this.playClip(f, clip);
    const impact = COMBAT_CLIP_INFO[clip].impact;
    const seq = f.attackSeq;
    this.schedule(impact, () => {
      // attack may have been interrupted (hit, KO, restart)
      if (f.attackSeq !== seq || f.avatar.currentClip !== clip) return;
      this.resolveStrike(f, clip);
    });
    this.notifyStatus();
    return true;
  }

  private resolveStrike(att: Fighter, clip: 'jab' | 'cross' | 'uppercut' | 'kick') {
    if (this.phase !== 'fight') return;
    const def = this.other(att);
    if (def.avatar.isDown || def.health <= 0) return;

    const dist = att.pos.distanceTo(def.pos);
    if (dist > REACH[clip]) {
      att.action = 'Missed!';
      if (att.id === 1) this.comboCount = 0;
      this.notifyStatus();
      return;
    }

    const hitPoint = def.pos.clone().add(new THREE.Vector3(0, clip === 'kick' ? 1.1 : 1.45, 0));
    const dir = new THREE.Vector3().subVectors(def.pos, att.pos).setY(0).normalize();

    if (def.guarding) {
      const dmg = Math.max(1, Math.round(DAMAGE[clip] * 0.15));
      def.health = Math.max(0, def.health - dmg);
      def.energy = Math.min(100, def.energy + 3);
      def.knock.addScaledVector(dir, KNOCKBACK[clip] * 3);
      this.playClip(def, 'guard_hit');
      this.spawnFx('block', hitPoint);
      att.action = 'Blocked';
      this.comboCount = 0;
    } else {
      const dmg = DAMAGE[clip];
      def.health = Math.max(0, def.health - dmg);
      att.energy = Math.min(100, att.energy + ENERGY_GAIN[clip]);
      def.energy = Math.min(100, def.energy + 4);
      def.knock.addScaledVector(dir, KNOCKBACK[clip] * 9);
      const heavy = clip !== 'jab';
      def.stun = heavy ? 0.55 : 0.3;
      def.attackSeq++; // cancels anything they had queued
      def.guarding = false;
      this.playClip(def, heavy ? 'hit_heavy' : 'hit');
      this.spawnFx(heavy ? 'heavy' : 'hit', hitPoint);
      this.comboCount = att.id === 1 ? this.comboCount + 1 : 0;
      this.comboTimer = 1.4;
    }

    this.checkWinner();
    this.notifyStatus();
  }

  private startFinisher(att: Fighter, def: Fighter) {
    att.energy = 0;
    att.attackSeq++;
    def.attackSeq++;
    att.action = 'POWER SLAM!';
    def.action = 'Grabbed!';
    att.guarding = false;
    def.guarding = false;
    att.stun = 1.8;
    def.stun = 3.8;

    // Pull the victim to a fixed grab distance directly in front of the attacker
    const dir = new THREE.Vector3().subVectors(def.pos, att.pos).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(att.id === 1 ? 1 : -1, 0, 0);
    dir.normalize();
    const grab = att.pos.clone().addScaledVector(dir, 1.4);
    grab.x = THREE.MathUtils.clamp(grab.x, -RING_LIMIT, RING_LIMIT);
    grab.z = THREE.MathUtils.clamp(grab.z, -RING_LIMIT, RING_LIMIT);
    def.pos.set(grab.x, FLOOR_Y, grab.z);
    def.knock.set(0, 0, 0);

    this.playClip(att, 'finisher');
    this.playClip(def, 'slammed');
    soundEngine.playBlockHit();

    const seqA = att.attackSeq;
    this.schedule(COMBAT_CLIP_INFO.finisher.impact, () => {
      if (att.attackSeq !== seqA || this.phase !== 'fight') return;
      def.health = Math.max(0, def.health - 32);
      def.energy = Math.min(100, def.energy + 6);
      this.spawnFx('slam', def.pos.clone().add(new THREE.Vector3(0, 0.9, 0)));
      this.hitStop = 0.12;
      if (def.health <= 0) {
        // keep the victim flat instead of popping back up
        this.playClip(def, 'down');
      }
      this.checkWinner();
      this.notifyStatus();
    });
    this.notifyStatus();
  }

  private checkWinner() {
    if (this.phase !== 'fight') return;
    const loser = this.fighters.find((f) => f.health <= 0);
    if (!loser) return;
    const winnerF = this.other(loser);
    this.phase = 'over';
    this.winner = winnerF.id === 1 ? 'Player 1' : 'Player 2';
    loser.action = 'K.O.!';
    winnerF.action = 'CHAMPION!';
    loser.guarding = false;
    loser.wantGuard = false;
    winnerF.guarding = false;
    soundEngine.playRingBell();
    // the player's own side decides win / lose jingle
    const youWin = this.youAre === 0 ? winnerF.id === 1 || this.mode === 'pass-and-play' : this.youAre === winnerF.id;
    if (youWin) soundEngine.playWin();
    else soundEngine.playDraw();
    this.hitStop = Math.max(this.hitStop, 0.2);
    this.shake = Math.max(this.shake, 0.35);
    if (loser.avatar.currentClip !== 'down') this.playClip(loser, 'ko');
    this.schedule(0.9, () => {
      this.playClip(winnerF, 'victory');
    });
    this.net?.send({ t: 'over', w: this.winner });
  }

  /* -------------------------------------------------------------- effects */

  private spawnFx(kind: 'hit' | 'heavy' | 'block' | 'slam', at: THREE.Vector3, fromNet = false) {
    const count = kind === 'slam' ? 26 : kind === 'heavy' ? 16 : kind === 'block' ? 8 : 10;
    const colour = kind === 'block' ? 0x7dd3fc : kind === 'slam' ? 0xfbbf24 : 0xfff1a8;
    for (let i = 0; i < count && this.sparks.length < 80; i++) {
      const m = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true }));
      m.position.copy(at);
      const speed = kind === 'slam' ? 6 : 4;
      const vel = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.4, (Math.random() - 0.5) * 2)
        .normalize()
        .multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel, life: 0, max: 0.35 + Math.random() * 0.25 });
    }
    switch (kind) {
      case 'hit':
        soundEngine.playPunchHit();
        this.shake = Math.max(this.shake, 0.08);
        this.hitStop = Math.max(this.hitStop, 0.04);
        break;
      case 'heavy':
        soundEngine.playKickHit();
        this.shake = Math.max(this.shake, 0.18);
        this.hitStop = Math.max(this.hitStop, 0.07);
        break;
      case 'block':
        soundEngine.playBlockHit();
        this.shake = Math.max(this.shake, 0.04);
        break;
      case 'slam':
        soundEngine.playFinisherSlam();
        this.shake = Math.max(this.shake, 0.45);
        break;
    }
    if (!fromNet) this.net?.send({ t: 'fx', k: kind, x: at.x, y: at.y, z: at.z });
  }

  private updateSparks(dt: number) {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      s.vel.y -= 9 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - s.life / s.max);
      if (s.life >= s.max) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      }
    }
  }

  /* --------------------------------------------------------------- networking */

  private handleNetMessage(m: Record<string, unknown>) {
    const t = m.t as string;
    if (this.netRole === 'host') {
      const f2 = this.fighters[1];
      if (t === 'in') {
        f2.input.set(Number(m.x) || 0, Number(m.z) || 0);
        if (f2.input.lengthSq() > 1) f2.input.normalize();
        f2.wantGuard = !!m.g;
      } else if (t === 'atk') {
        if (m.k === 'punch' || m.k === 'kick' || m.k === 'finisher') this.tryAttack(f2, m.k);
      } else if (t === 'rematch') {
        this.reset();
      }
      return;
    }

    // guest
    const [f1, f2] = this.fighters;
    if (t === 'st') {
      const phase = m.ph as MatchPhase;
      const fs = m.f as number[][];
      [f1, f2].forEach((f, i) => {
        const d = fs[i];
        f.netTarget.set(d[0], FLOOR_Y, d[1]);
        f.health = d[2];
        f.energy = d[3];
        f.guarding = d[4] === 1;
        f.animFwd = d[5];
        f.animSide = d[6];
        f.avatar.setGuarding(f.guarding);
      });
      f1.action = String(m.a1 ?? 'Ready');
      f2.action = String(m.a2 ?? 'Ready');
      this.countdownT = Number(m.cd) || 0;
      this.winner = (m.w as CombatStatus['winner']) ?? null;
      this.comboCount = 0;
      if (phase !== this.phase) {
        this.phase = phase;
        if (phase === 'fight') soundEngine.playRingBell();
      }
      this.notifyStatus();
    } else if (t === 'clip') {
      const f = this.fighters[(Number(m.id) || 1) - 1];
      f.avatar.play(String(m.n), Number(m.s) || 1);
      if (m.n === 'kick') soundEngine.playTehelkaKick();
      else if (m.n === 'jab' || m.n === 'cross' || m.n === 'uppercut') soundEngine.playPunchWhoosh();
    } else if (t === 'fx') {
      this.spawnFx(m.k as 'hit' | 'heavy' | 'block' | 'slam', new THREE.Vector3(Number(m.x), Number(m.y), Number(m.z)), true);
    } else if (t === 'reset') {
      this.resetMatchState();
      this.phase = 'countdown';
      this.notifyStatus();
    } else if (t === 'over') {
      this.winner = (m.w as CombatStatus['winner']) ?? null;
      soundEngine.playRingBell();
      if (this.winner && this.youAre === (this.winner === 'Player 1' ? 1 : 2)) soundEngine.playWin();
      else soundEngine.playDraw();
    }
  }

  private broadcastSnapshot(dt: number) {
    if (this.netRole !== 'host' || !this.net) return;
    this.snapTimer -= dt;
    if (this.snapTimer > 0) return;
    this.snapTimer = 1 / 20;
    const pack = (f: Fighter) => [
      +f.pos.x.toFixed(3),
      +f.pos.z.toFixed(3),
      f.health,
      f.energy,
      f.guarding ? 1 : 0,
      +f.animFwd.toFixed(2),
      +f.animSide.toFixed(2),
    ];
    this.net.send({
      t: 'st',
      ph: this.phase,
      cd: +this.countdownT.toFixed(2),
      w: this.winner,
      a1: this.fighters[0].action,
      a2: this.fighters[1].action,
      f: [pack(this.fighters[0]), pack(this.fighters[1])],
    });
  }

  /* ------------------------------------------------------------- simulation */

  private moveFighter(f: Fighter, dt: number) {
    const foe = this.other(f);
    const toFoe = new THREE.Vector3().subVectors(foe.pos, f.pos).setY(0);
    const dist = toFoe.length();
    if (dist > 1e-4) toFoe.divideScalar(dist);
    const perp = new THREE.Vector3(-toFoe.z, 0, toFoe.x);

    const locked = f.stun > 0 || f.avatar.isDown || this.phase !== 'fight' || (f.avatar.isBusy && f.avatar.currentClip !== null);
    const attacking = !!f.avatar.currentClip && ATTACK_CLIPS.has(f.avatar.currentClip);
    let speed = MOVE_SPEED * (f.guarding ? 0.45 : 1) * (attacking ? 0.25 : 1);
    if (this.mode === 'vs-ai' && f.id === 2) speed *= AI_PROFILE[this.difficulty].speed;

    if (!locked || attacking) {
      f.pos.x += f.input.x * speed * dt;
      f.pos.z += f.input.y * speed * dt;
    }

    // knockback glides and decays
    if (f.knock.lengthSq() > 1e-4) {
      f.pos.addScaledVector(f.knock, dt);
      f.knock.multiplyScalar(Math.exp(-9 * dt));
    }

    // keep fighters apart & in the ring
    const d2 = new THREE.Vector3().subVectors(f.pos, foe.pos).setY(0);
    const gap = d2.length();
    if (gap < MIN_GAP && gap > 1e-4 && !(f.avatar.currentClip === 'finisher' || f.avatar.currentClip === 'slammed')) {
      f.pos.addScaledVector(d2.divideScalar(gap), (MIN_GAP - gap) * 0.6);
    }
    f.pos.x = THREE.MathUtils.clamp(f.pos.x, -RING_LIMIT, RING_LIMIT);
    f.pos.z = THREE.MathUtils.clamp(f.pos.z, -RING_LIMIT, RING_LIMIT);
    f.pos.y = FLOOR_Y;

    // animation helpers (movement relative to the opponent)
    const moving = !locked && f.input.lengthSq() > 0.01;
    f.animFwd = moving ? f.input.x * toFoe.x + f.input.y * toFoe.z : 0;
    f.animSide = moving ? f.input.x * perp.x + f.input.y * perp.z : 0;
  }

  private faceOpponent(f: Fighter, dt: number) {
    const foe = this.other(f);
    const dx = foe.pos.x - f.pos.x;
    const dz = foe.pos.z - f.pos.z;
    if (Math.abs(dx) + Math.abs(dz) < 1e-4) return;
    const target = Math.atan2(dx, dz);
    let diff = target - f.avatar.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    f.avatar.group.rotation.y += diff * Math.min(1, dt * 16);
  }

  private updateAI(f: Fighter, dt: number) {
    const foe = this.other(f);
    const p = AI_PROFILE[this.difficulty];
    const ai = f.ai;
    ai.timer -= dt;
    ai.strafeTimer -= dt;
    const dist = f.pos.distanceTo(foe.pos);

    // --- reacting to incoming attacks (guard) ---
    if (foe.attackSeq !== ai.seenSeq) {
      ai.seenSeq = foe.attackSeq;
      const incoming = foe.avatar.currentClip && ATTACK_CLIPS.has(foe.avatar.currentClip);
      if (incoming && dist < 3.0 && Math.random() < p.guard) {
        ai.guardHold = 0.35 + Math.random() * 0.35;
      }
    }
    if (ai.guardHold > 0) {
      ai.guardHold -= dt;
      f.wantGuard = true;
      f.input.set(0, 0);
      return;
    }
    f.wantGuard = false;

    if (!this.canAct(f)) {
      f.input.set(0, 0);
      return;
    }

    // --- movement: hold fighting range, circle the opponent ---
    const toFoe = new THREE.Vector2(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z).normalize();
    const perp = new THREE.Vector2(-toFoe.y, toFoe.x);
    if (ai.strafeTimer <= 0) {
      ai.strafe = Math.random() < 0.5 ? 1 : -1;
      ai.strafeTimer = 0.8 + Math.random() * 1.6;
    }
    f.input.set(0, 0);
    if (dist > 2.15) f.input.addScaledVector(toFoe, 1);
    else if (dist < 1.35) f.input.addScaledVector(toFoe, -0.8);
    if (dist < 3.4) f.input.addScaledVector(perp, ai.strafe * 0.45);
    if (f.input.lengthSq() > 1) f.input.normalize();

    // --- attacks ---
    if (ai.timer <= 0 && dist < 2.7) {
      ai.timer = p.react * (0.6 + Math.random() * 0.9) / (0.5 + p.aggression);
      if (f.energy >= 100 && dist < 3.2) {
        this.tryAttack(f, 'finisher');
        return;
      }
      const r = Math.random();
      if (r < 0.2 * (1.2 - p.aggression)) {
        // hesitate
        return;
      }
      if (dist > 1.7 && r > 0.72) this.tryAttack(f, 'kick');
      else this.tryAttack(f, 'punch');
      // chain a follow-up on higher difficulties
      if (p.aggression > 0.5 && Math.random() < p.aggression * 0.5) {
        this.schedule(0.38, () => {
          if (this.phase === 'fight' && f.pos.distanceTo(foe.pos) < 2.6) this.tryAttack(f, 'punch');
        });
      }
    }
  }

  protected update(rawDelta: number) {
    this.elapsed += rawDelta;
    const dt = rawDelta * (this.hitStop > 0 ? 0.12 : 1);
    this.hitStop = Math.max(0, this.hitStop - rawDelta);
    const [f1, f2] = this.fighters;

    if (this.comboTimer > 0) {
      this.comboTimer -= rawDelta;
      if (this.comboTimer <= 0 && this.comboCount) {
        this.comboCount = 0;
        this.notifyStatus();
      }
    }

    if (this.netRole === 'guest') {
      this.updateGuest(dt, rawDelta);
    } else {
      this.updateAuthoritative(dt);
    }

    f1.avatar.update(dt, false, false, false);
    f2.avatar.update(dt, false, false, false);
    this.updateSparks(rawDelta);
    this.updateCamera(rawDelta);
  }

  private updateAuthoritative(dt: number) {
    const [f1, f2] = this.fighters;

    if (this.phase === 'countdown') {
      this.countdownT -= dt;
      const shown = Math.max(0, Math.ceil(this.countdownT));
      if (shown !== this.lastCountdownShown) {
        this.lastCountdownShown = shown;
        if (shown > 0) soundEngine.playHover();
        this.notifyStatus();
      }
      if (this.countdownT <= 0) {
        this.phase = 'fight';
        soundEngine.playRingBell();
        f1.action = 'FIGHT!';
        f2.action = 'FIGHT!';
        this.notifyStatus();
      }
    }

    if (this.phase === 'fight') {
      this.pollLocalInput();
      if (this.mode === 'vs-ai') this.updateAI(f2, dt);
    } else if (this.phase !== 'over') {
      f1.input.set(0, 0);
      f2.input.set(0, 0);
    } else {
      f1.input.set(0, 0);
      f2.input.set(0, 0);
      f1.wantGuard = false;
      f2.wantGuard = false;
    }

    // timers, guard, movement
    for (const f of this.fighters) {
      f.stun = Math.max(0, f.stun - dt);
      const free =
        this.phase === 'fight' &&
        f.stun <= 0 &&
        !f.avatar.isDown &&
        (!f.avatar.isBusy || f.avatar.currentClip === 'guard_hit');
      f.guarding = free && f.wantGuard;
      f.avatar.setGuarding(f.guarding);
      this.moveFighter(f, dt);
      this.faceOpponent(f, dt);
      f.avatar.setCombatMotion(f.animFwd, f.animSide);
    }

    // scheduled impact frames
    for (let i = this.pending.length - 1; i >= 0; i--) {
      this.pending[i].t -= dt;
      if (this.pending[i].t <= 0) {
        const { fn } = this.pending[i];
        this.pending.splice(i, 1);
        fn();
      }
    }

    this.broadcastSnapshot(dt);
  }

  private updateGuest(dt: number, rawDelta: number) {
    const [f1, f2] = this.fighters;
    if (this.phase === 'countdown') {
      this.countdownT -= rawDelta;
      const shown = Math.max(0, Math.ceil(this.countdownT));
      if (shown !== this.lastCountdownShown) {
        this.lastCountdownShown = shown;
        if (shown > 0) soundEngine.playHover();
        this.notifyStatus();
      }
    }
    for (const f of this.fighters) {
      // glide toward the host's authoritative position
      f.pos.x += (f.netTarget.x - f.pos.x) * Math.min(1, dt * 18);
      f.pos.z += (f.netTarget.z - f.pos.z) * Math.min(1, dt * 18);
      f.pos.y = FLOOR_Y;
      this.faceOpponent(f, dt);
      f.avatar.setCombatMotion(f.animFwd, f.animSide);
    }
    void f1;
    void f2;

    // send our controls (on change + a light heartbeat)
    if (this.phase === 'fight') {
      let [ax, az] = this.readKeyAxes(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'], ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
      ax = Math.max(-1, Math.min(1, ax + this.touchMove.x));
      az = Math.max(-1, Math.min(1, az + this.touchMove.y));
      const v = this.cameraRelative(ax, az);
      const g = this.keys.has('KeyL') || this.touchGuard;
      this.inputTimer -= rawDelta;
      const changed =
        Math.abs(v.x - this.lastSentInput.x) > 0.02 || Math.abs(v.y - this.lastSentInput.z) > 0.02 || g !== this.lastSentInput.g;
      if (changed || this.inputTimer <= 0) {
        this.inputTimer = 0.1;
        this.lastSentInput = { x: v.x, z: v.y, g };
        this.net?.send({ t: 'in', x: +v.x.toFixed(3), z: +v.y.toFixed(3), g });
      }
    } else if (this.lastSentInput.x !== 0 || this.lastSentInput.z !== 0 || this.lastSentInput.g) {
      this.lastSentInput = { x: 0, z: 0, g: false };
      this.net?.send({ t: 'in', x: 0, z: 0, g: false });
    }
  }

  private updateCamera(rawDelta: number) {
    const [f1, f2] = this.fighters;
    const mid = new THREE.Vector3().addVectors(f1.pos, f2.pos).multiplyScalar(0.5);
    mid.y = 1.45;
    this.focus.lerp(mid, Math.min(1, rawDelta * 4));
    this.target.copy(this.focus);

    this.shake = Math.max(0, this.shake - rawDelta * 1.2);
    this.updateCameraOrbit();
    if (this.shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * this.shake;
    }
  }

  /* ------------------------------------------------------------------ status */

  private notifyStatus() {
    if (!this.onCombatUpdate) return;
    const [f1, f2] = this.fighters ?? [];
    if (!f1 || !f2) return;
    this.onCombatUpdate({
      p1Health: Math.round(f1.health),
      p2Health: Math.round(f2.health),
      p1Energy: Math.round(f1.energy),
      p2Energy: Math.round(f2.energy),
      winner: this.winner,
      mode: this.mode,
      p1Action: f1.action,
      p2Action: f2.action,
      phase: this.phase,
      countdown: Math.max(0, Math.ceil(this.countdownT)),
      youAre: this.youAre,
      difficulty: this.difficulty,
      combo: this.comboCount,
    });
  }

  protected onGamePointerDown(_e: PointerEvent) {}
  protected onGamePointerMove(_e: PointerEvent) {}
  protected onGamePointerUp(_e: PointerEvent) {}

  public destroy() {
    super.destroy();
    this.detachNet();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.sparks.forEach((s) => {
      (s.mesh.material as THREE.Material).dispose();
    });
    this.sparks = [];
    this.sparkGeo.dispose();
  }
}
