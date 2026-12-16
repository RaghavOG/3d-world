import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

interface PoolBall {
  num: number; // 0 = cue, 1..7 solids, 8 = eight ball, 9..15 stripes
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  pocketed: boolean;
}

const FELT_W = 5.4;
const FELT_L = 9.8;
const HALF_W = FELT_W / 2;
const HALF_L = FELT_L / 2;
const BALL_R = 0.16;
const POCKET_R = 0.34;
const POCKETS: Array<[number, number]> = [
  [-HALF_W, -HALF_L],
  [HALF_W, -HALF_L],
  [-HALF_W, 0],
  [HALF_W, 0],
  [-HALF_W, HALF_L],
  [HALF_W, HALF_L],
];

const BALL_COLORS: number[] = [
  0xf8fafc, // 0 cue
  0xfacc15, 0x2563eb, 0xef4444, 0x7c3aed, 0xf97316, 0x16a34a, 0x991b1b, // 1..7 solids
  0x0f172a, // 8 black
  0xfde047, 0x60a5fa, 0xfb7185, 0xa78bfa, 0xfb923c, 0x4ade80, 0xdc2626, // 9..15 stripes
];

export class Pool8Ball3D extends BaseArcadeEngine {
  private ballsGroup = new THREE.Group();
  private cueStick!: THREE.Mesh;
  private aimLine!: THREE.Mesh;
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_R);
  private planeHit = new THREE.Vector3();

  private balls: PoolBall[] = [];
  private isMoving = false;
  private turn: 1 | 2 = 1;
  private p1Group: 'solids' | 'stripes' | null = null;
  private p2Group: 'solids' | 'stripes' | null = null;
  private aimAngle = 0;
  private shotPower = 0.65;
  private draggingCue = false;
  private isOver = false;
  private winner: 1 | 2 | null = null;
  private statusText = 'Drag back from the white cue ball to break!';
  private pocketedInTurn: number[] = [];
  public localPlayerNum: 1 | 2 = 1;
  public onOnlineShoot?: (aimAngle: number, shotPower: number) => void;
  public onOnlineSync?: (payload: { balls: Array<{ num: number; x: number; z: number; pocketed: boolean }>; turn: 1 | 2; p1Group: 'solids' | 'stripes' | null; p2Group: 'solids' | 'stripes' | null }) => void;

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 13.0, theta: 0, phi: Math.PI / 3.8 };
    this.setCameraTarget(0, 0, 0);

    this.scene.background = new THREE.Color(0x06100e);

    // Emerald cloth bed
    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(FELT_W, 0.16, FELT_L),
      new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.78 })
    );
    felt.position.y = -0.08;
    felt.receiveShadow = true;
    this.scene.add(felt);

    // Wood rails
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.45 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, FELT_L + 0.84), woodMat);
    railL.position.set(-HALF_W - 0.21, 0.12, 0);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, FELT_L + 0.84), woodMat);
    railR.position.set(HALF_W + 0.21, 0.12, 0);
    const railT = new THREE.Mesh(new THREE.BoxGeometry(FELT_W, 0.34, 0.42), woodMat);
    railT.position.set(0, 0.12, -HALF_L - 0.21);
    const railB = new THREE.Mesh(new THREE.BoxGeometry(FELT_W, 0.34, 0.42), woodMat);
    railB.position.set(0, 0.12, HALF_L + 0.21);
    this.scene.add(railL, railR, railT, railB);

    // 6 Pockets
    const pMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    for (const [px, pz] of POCKETS) {
      const pMesh = new THREE.Mesh(new THREE.CylinderGeometry(POCKET_R, POCKET_R, 0.05, 20), pMat);
      pMesh.position.set(px, 0.01, pz);
      this.scene.add(pMesh);
    }

    // Cue stick + Aim guide
    this.cueStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.06, 3.6, 12),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 })
    );
    this.cueStick.rotation.x = Math.PI / 2;
    this.scene.add(this.cueStick);

    this.aimLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.04, 3.0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.aimLine.rotation.x = -Math.PI / 2;
    this.scene.add(this.aimLine);

    this.scene.add(this.ballsGroup);
    window.addEventListener('keydown', this.onKeyDown);
    this.reset();
  }

  public override destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    super.destroy();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isMoving || this.isOver) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.aimAngle += 0.08;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.aimAngle -= 0.08;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.shotPower = Math.min(1, this.shotPower + 0.08);
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.shotPower = Math.max(0.15, this.shotPower - 0.08);
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.triggerPrimaryAction();
    }
    this.updateAimVisuals();
  };

  public reset(): void {
    while (this.ballsGroup.children.length > 0) {
      const m = this.ballsGroup.children[0] as THREE.Mesh;
      this.ballsGroup.remove(m);
      m.geometry?.dispose();
    }
    this.balls = [];
    this.turn = 1;
    this.p1Group = null;
    this.p2Group = null;
    this.isMoving = false;
    this.isOver = false;
    this.winner = null;
    this.aimAngle = 0;
    this.shotPower = 0.72;
    this.statusText = 'Drag back from the white cue ball & release to Break!';

    const addBall = (num: number, x: number, z: number) => {
      const mat = new THREE.MeshStandardMaterial({
        color: BALL_COLORS[num] ?? 0xffffff,
        roughness: 0.2,
        metalness: num === 8 ? 0.4 : 0.15,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 20), mat);
      if (num >= 9) {
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(BALL_R * 1.01, BALL_R * 1.01, BALL_R * 0.65, 20),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        mesh.add(stripe);
      }
      mesh.castShadow = true;
      mesh.position.set(x, BALL_R, z);
      this.ballsGroup.add(mesh);
      this.balls.push({ num, mesh, x, z, vx: 0, vz: 0, pocketed: false });
    };

    // Cue ball
    addBall(0, 0, 2.5);

    // 15-ball rack pyramid centered at z = -2.3
    const rackOrder = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
    let k = 0;
    const spacingX = BALL_R * 2.08;
    const spacingZ = BALL_R * 1.82;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const x = (col - row * 0.5) * spacingX;
        const z = -2.2 - row * spacingZ;
        addBall(rackOrder[k++], x, z);
      }
    }

    this.updateAimVisuals();
    this.emitState();
  }

  private updateAimVisuals() {
    const cue = this.balls[0];
    const isMyOnlineTurn = this.mode === 'online' && this.turn === this.localPlayerNum;
    const isLocalTurn = this.mode === 'pass-and-play' || (this.mode === 'vs-ai' && this.turn === 1) || isMyOnlineTurn;
    const show = Boolean(cue && !cue.pocketed && !this.isMoving && !this.isOver && isLocalTurn);
    this.cueStick.visible = show;
    this.aimLine.visible = show;
    if (!show || !cue) return;

    const pullDist = 2.0 + this.shotPower * 0.9;
    this.cueStick.position.set(
      cue.x + Math.sin(this.aimAngle) * pullDist,
      BALL_R + 0.08,
      cue.z + Math.cos(this.aimAngle) * pullDist
    );
    this.cueStick.rotation.y = this.aimAngle;

    this.aimLine.position.set(
      cue.x - Math.sin(this.aimAngle) * 1.65,
      0.02,
      cue.z - Math.cos(this.aimAngle) * 1.65
    );
    this.aimLine.rotation.y = this.aimAngle;
  }

  public override nudgeControl(dx: number, dy: number): void {
    if (this.isMoving || this.isOver) return;
    this.aimAngle -= dx * 0.12;
    this.shotPower = THREE.MathUtils.clamp(this.shotPower - dy * 0.08, 0.15, 1.0);
    this.updateAimVisuals();
  }

  public applyRemoteShot(aimAngle: number, shotPower: number) {
    if (this.isMoving || this.isOver) return;
    this.aimAngle = aimAngle;
    this.shotPower = shotPower;
    this.triggerPrimaryAction(true);
  }

  public applyRemoteSync(payload: { balls: Array<{ num: number; x: number; z: number; pocketed: boolean }>; turn: 1 | 2; p1Group: 'solids' | 'stripes' | null; p2Group: 'solids' | 'stripes' | null }) {
    for (const snap of payload.balls) {
      const b = this.balls.find((item) => item.num === snap.num);
      if (!b) continue;
      b.x = snap.x;
      b.z = snap.z;
      b.vx = 0;
      b.vz = 0;
      b.pocketed = snap.pocketed;
      b.mesh.visible = !snap.pocketed;
      b.mesh.position.set(snap.x, BALL_R, snap.z);
    }
    this.isMoving = false;
    this.turn = payload.turn;
    this.p1Group = payload.p1Group;
    this.p2Group = payload.p2Group;
    this.updateAimVisuals();
    this.emitState();
  }

  public override triggerPrimaryAction(fromRemote = false): void {
    const cue = this.balls[0];
    if (!cue || cue.pocketed || this.isMoving || this.isOver) return;
    if (!fromRemote && this.mode === 'online' && this.turn !== this.localPlayerNum) return;
    if (!fromRemote && this.mode === 'online') {
      this.onOnlineShoot?.(this.aimAngle, this.shotPower);
    }
    const speed = 4.0 + this.shotPower * 16.5;
    cue.vx = -Math.sin(this.aimAngle) * speed;
    cue.vz = -Math.cos(this.aimAngle) * speed;
    this.isMoving = true;
    this.pocketedInTurn = [];
    this.cueStick.visible = false;
    this.aimLine.visible = false;
    soundEngine.playPlace('X');
  }

  private runAiTurn() {
    if (this.isOver) return;
    const cue = this.balls[0];
    const targetBalls = this.balls.filter((b) => {
      if (b.num === 0 || b.pocketed) return false;
      if (b.num === 8) {
        const myGroup = this.p2Group;
        if (!myGroup) return false;
        const leftInGroup = this.balls.some(
          (o) => !o.pocketed && (myGroup === 'solids' ? o.num >= 1 && o.num <= 7 : o.num >= 9 && o.num <= 15)
        );
        return !leftInGroup;
      }
      if (!this.p2Group) return true;
      return this.p2Group === 'solids' ? b.num <= 7 : b.num >= 9;
    });

    const chosen = targetBalls[0] || this.balls.find((b) => !b.pocketed && b.num === 8) || this.balls[1];
    if (chosen && cue) {
      const dx = cue.x - chosen.x;
      const dz = cue.z - chosen.z;
      const err = (Math.random() - 0.5) * (this.aiDifficulty === 'hard' ? 0.06 : 0.22);
      this.aimAngle = Math.atan2(dx, dz) + err;
      this.shotPower = 0.72;
      this.triggerPrimaryAction();
    }
  }

  protected update(delta: number): void {
    if (!this.isMoving || this.isOver) return;

    const subSteps = 6;
    const dt = delta / subSteps;
    let anyActive = false;

    for (let s = 0; s < subSteps; s++) {
      for (const b of this.balls) {
        if (b.pocketed) continue;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.vx *= Math.pow(0.982, dt * 60);
        b.vz *= Math.pow(0.982, dt * 60);

        // Pocket check
        for (const [px, pz] of POCKETS) {
          if (Math.hypot(b.x - px, b.z - pz) < POCKET_R) {
            b.pocketed = true;
            b.vx = 0;
            b.vz = 0;
            b.mesh.visible = false;
            this.pocketedInTurn.push(b.num);
            soundEngine.playPlace('O');
            break;
          }
        }
        if (b.pocketed) continue;

        // Cushion bounces
        if (b.x < -HALF_W + BALL_R) {
          b.x = -HALF_W + BALL_R;
          b.vx = Math.abs(b.vx) * 0.88;
        } else if (b.x > HALF_W - BALL_R) {
          b.x = HALF_W - BALL_R;
          b.vx = -Math.abs(b.vx) * 0.88;
        }
        if (b.z < -HALF_L + BALL_R) {
          b.z = -HALF_L + BALL_R;
          b.vz = Math.abs(b.vz) * 0.88;
        } else if (b.z > HALF_L - BALL_R) {
          b.z = HALF_L - BALL_R;
          b.vz = -Math.abs(b.vz) * 0.88;
        }
      }

      // Elastic ball-to-ball collisions
      for (let i = 0; i < this.balls.length; i++) {
        const a = this.balls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < this.balls.length; j++) {
          const b = this.balls[j];
          if (b.pocketed) continue;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          const minDist = BALL_R * 2;
          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.z -= nz * overlap;
            b.x += nx * overlap;
            b.z += nz * overlap;

            const dvx = a.vx - b.vx;
            const dvz = a.vz - b.vz;
            const vn = dvx * nx + dvz * nz;
            if (vn > 0) {
              const imp = vn * 0.96;
              a.vx -= imp * nx;
              a.vz -= imp * nz;
              b.vx += imp * nx;
              b.vz += imp * nz;
            }
          }
        }
      }
    }

    for (const b of this.balls) {
      if (!b.pocketed) {
        b.mesh.position.set(b.x, BALL_R, b.z);
        if (Math.hypot(b.vx, b.vz) > 0.06) {
          anyActive = true;
        } else {
          b.vx = 0;
          b.vz = 0;
        }
      }
    }

    if (!anyActive) {
      this.finishTurn();
    }
  }

  private finishTurn() {
    this.isMoving = false;
    const cue = this.balls[0];
    const scratched = this.pocketedInTurn.includes(0);
    if (scratched && cue) {
      cue.pocketed = false;
      cue.x = 0;
      cue.z = 2.5;
      cue.vx = 0;
      cue.vz = 0;
      cue.mesh.position.set(0, BALL_R, 2.5);
      cue.mesh.visible = true;
    }

    // 8-ball sunk check
    if (this.pocketedInTurn.includes(8)) {
      const myGroup = this.turn === 1 ? this.p1Group : this.p2Group;
      const groupLeft = myGroup
        ? this.balls.some((b) => !b.pocketed && (myGroup === 'solids' ? b.num >= 1 && b.num <= 7 : b.num >= 9))
        : true;
      this.isOver = true;
      if (scratched || groupLeft) {
        this.winner = this.turn === 1 ? 2 : 1;
        this.statusText = `Player ${this.turn} sank 8-ball early! Player ${this.winner} wins!`;
      } else {
        this.winner = this.turn;
        this.statusText = `Player ${this.winner} legally sank the 8-Ball & WINS!`;
        if (this.winner === 1) soundEngine.playWin();
      }
      this.emitState();
      return;
    }

    // Assign solids/stripes on first non-8 ball pocket
    if (!this.p1Group) {
      const firstObj = this.pocketedInTurn.find((n) => n !== 0 && n !== 8);
      if (firstObj !== undefined) {
        const isSolid = firstObj <= 7;
        if (this.turn === 1) {
          this.p1Group = isSolid ? 'solids' : 'stripes';
          this.p2Group = isSolid ? 'stripes' : 'solids';
        } else {
          this.p2Group = isSolid ? 'solids' : 'stripes';
          this.p1Group = isSolid ? 'stripes' : 'solids';
        }
      }
    }

    const keepTurn = !scratched && this.pocketedInTurn.some((n) => n !== 0);
    if (!keepTurn) {
      this.turn = this.turn === 1 ? 2 : 1;
    }

    this.statusText = scratched
      ? `Scratch! Cue re-spotted — Player ${this.turn}'s turn.`
      : keepTurn
      ? `Nice pot! Player ${this.turn} shoots again.`
      : `Player ${this.turn}'s turn (${this.turn === 1 ? this.p1Group || 'Open Table' : this.p2Group || 'Open Table'}).`;

    this.updateAimVisuals();
    this.emitState();

    if (this.mode === 'online') {
      this.onOnlineSync?.({
        balls: this.balls.map((b) => ({ num: b.num, x: b.x, z: b.z, pocketed: b.pocketed })),
        turn: this.turn,
        p1Group: this.p1Group,
        p2Group: this.p2Group,
      });
    }

    if (this.mode === 'vs-ai' && this.turn === 2 && !this.isOver) {
      setTimeout(() => this.runAiTurn(), 550);
    }
  }

  private aimFromPointer() {
    const cue = this.balls[0];
    if (!cue) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(this.plane, this.planeHit)) {
      const dx = this.planeHit.x - cue.x;
      const dz = this.planeHit.z - cue.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.15) {
        this.aimAngle = Math.atan2(dx, dz);
        this.shotPower = THREE.MathUtils.clamp(dist / 3.8, 0.15, 1.0);
        this.updateAimVisuals();
      }
    }
  }

  protected onGamePointerDown(_e: PointerEvent): void {
    if (this.isMoving || this.isOver || (this.mode === 'vs-ai' && this.turn === 2) || (this.mode === 'online' && this.turn !== this.localPlayerNum)) return;
    this.draggingCue = true;
    this.aimFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    if (!this.draggingCue) return;
    this.aimFromPointer();
  }

  protected onGamePointerUp(_e: PointerEvent): void {
    if (!this.draggingCue) return;
    this.draggingCue = false;
    this.triggerPrimaryAction();
  }

  private emitState() {
    const p1Left = this.balls.filter((b) => !b.pocketed && (this.p1Group === 'stripes' ? b.num >= 9 : b.num >= 1 && b.num <= 7)).length;
    const p2Left = this.balls.filter((b) => !b.pocketed && (this.p2Group === 'solids' ? b.num >= 1 && b.num <= 7 : b.num >= 9)).length;
    this.onArcadeUpdate?.({
      gameId: 'pool-8ball',
      headline: this.isOver
        ? this.statusText
        : `${
            this.mode === 'online'
              ? this.turn === this.localPlayerNum
                ? 'Your Shot (Online)'
                : "Friend's Shot..."
              : this.turn === 1
              ? 'Your Shot'
              : this.mode === 'vs-ai'
              ? 'AI Aiming...'
              : 'P2 Shot'
          } • 8-Ball Pool`,
      subline: this.statusText,
      scorePrimary: 7 - p1Left,
      scoreSecondary: 7 - p2Left,
      scoreLabelPrimary: `P1 ${this.p1Group || 'Balls'}`,
      scoreLabelSecondary: `${this.mode === 'vs-ai' ? 'AI' : 'P2'} ${this.p2Group || 'Balls'}`,
      isGameOver: this.isOver,
      winnerText: this.isOver ? `Player ${this.winner} Wins 8-Ball!` : null,
      submitScoreValue: this.winner === (this.mode === 'online' ? this.localPlayerNum : 1) ? 500 + p2Left * 40 : 0,
      controlsHint: 'Drag Back from Cue Ball & Release to Shoot • Or A/D + Space',
      supportsDifficulty: true,
      supportsTwoPlayer: true,
      supportsOnline: true,
      primaryActionLabel:
        !this.isMoving && !this.isOver && (this.mode === 'pass-and-play' || (this.mode === 'vs-ai' && this.turn === 1) || (this.mode === 'online' && this.turn === this.localPlayerNum)) ? 'Shoot Cue' : undefined,
    });
  }
}
