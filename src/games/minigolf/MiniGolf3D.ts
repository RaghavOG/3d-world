import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

interface HoleDef {
  name: string;
  par: number;
  start: [number, number];
  cup: [number, number];
  boxes: Array<{ x: number; z: number; w: number; d: number }>;
  bumpers: Array<{ x: number; z: number; r: number }>;
}

const HOLES: HoleDef[] = [
  {
    name: 'Hole 1: Emerald Straight',
    par: 2,
    start: [0, 5.0],
    cup: [0, -5.0],
    boxes: [
      { x: -2.2, z: 0, w: 0.35, d: 12.2 },
      { x: 2.2, z: 0, w: 0.35, d: 12.2 },
      { x: 0, z: 6.1, w: 4.7, d: 0.35 },
      { x: 0, z: -6.1, w: 4.7, d: 0.35 },
    ],
    bumpers: [{ x: 0, z: 0, r: 0.52 }],
  },
  {
    name: 'Hole 2: Bank Shot Dogleg',
    par: 3,
    start: [-2.4, 5.0],
    cup: [2.4, -4.8],
    boxes: [
      { x: -4.2, z: 0, w: 0.35, d: 12.2 },
      { x: 4.2, z: 0, w: 0.35, d: 12.2 },
      { x: 0, z: 6.1, w: 8.7, d: 0.35 },
      { x: 0, z: -6.1, w: 8.7, d: 0.35 },
      // Center baffle wall forcing an angled bank shot
      { x: -0.6, z: 0.6, w: 4.6, d: 0.45 },
      { x: 1.4, z: -2.1, w: 4.0, d: 0.45 },
    ],
    bumpers: [],
  },
  {
    name: 'Hole 3: Pinball Slalom',
    par: 3,
    start: [0, 5.2],
    cup: [0, -5.2],
    boxes: [
      { x: -2.8, z: 0, w: 0.35, d: 12.6 },
      { x: 2.8, z: 0, w: 0.35, d: 12.6 },
      { x: 0, z: 6.3, w: 5.9, d: 0.35 },
      { x: 0, z: -6.3, w: 5.9, d: 0.35 },
    ],
    bumpers: [
      { x: -0.9, z: 2.2, r: 0.48 },
      { x: 0.9, z: 0.4, r: 0.48 },
      { x: -0.9, z: -1.4, r: 0.48 },
      { x: 0.9, z: -3.0, r: 0.48 },
    ],
  },
];

const BALL_R = 0.16;
const CUP_R = 0.3;

export class MiniGolf3D extends BaseArcadeEngine {
  private courseGroup = new THREE.Group();
  private ballMesh!: THREE.Mesh;
  private aimArrow!: THREE.Group;
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_R);
  private planeHit = new THREE.Vector3();

  private holeIndex = 0;
  private strokesOnHole = 0;
  private totalStrokes = 0;
  private totalPar = 0;
  private ballPos = new THREE.Vector2(0, 5);
  private ballVel = new THREE.Vector2(0, 0);
  private aimAngle = 0;
  private aimPower = 0.55;
  private draggingShot = false;
  private isMoving = false;
  private isOver = false;
  private cupSunkTimer = 0;

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 14.5, theta: 0, phi: Math.PI / 3.4 };
    this.setCameraTarget(0, 0, 0);

    this.scene.background = new THREE.Color(0x071318);
    this.scene.add(this.courseGroup);

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.aimArrow = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 1.4),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    shaft.position.z = -0.8;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.35, 10),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -1.6;
    this.aimArrow.add(shaft, tip);
    this.scene.add(this.aimArrow);

    window.addEventListener('keydown', this.onKeyDown);
    this.reset();
  }

  public override destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    super.destroy();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.aimAngle += 0.1;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.aimAngle -= 0.1;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.aimPower = Math.min(1, this.aimPower + 0.08);
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.aimPower = Math.max(0.15, this.aimPower - 0.08);
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.triggerPrimaryAction();
    }
    this.updateAimVisual();
  };

  public reset(): void {
    this.holeIndex = 0;
    this.totalStrokes = 0;
    this.totalPar = HOLES.reduce((acc, h) => acc + h.par, 0);
    this.isOver = false;
    this.loadHole(0);
  }

  private loadHole(idx: number) {
    this.holeIndex = idx;
    const hole = HOLES[idx];
    this.strokesOnHole = 0;
    this.ballPos.set(hole.start[0], hole.start[1]);
    this.ballVel.set(0, 0);
    this.aimAngle = Math.atan2(-(hole.cup[0] - hole.start[0]), -(hole.cup[1] - hole.start[1]));
    this.aimPower = 0.58;
    this.isMoving = false;
    this.cupSunkTimer = 0;

    while (this.courseGroup.children.length > 0) {
      const m = this.courseGroup.children[0] as THREE.Mesh;
      this.courseGroup.remove(m);
      m.geometry?.dispose();
    }

    const floorW = idx === 1 ? 8.8 : idx === 2 ? 6.0 : 4.8;
    const green = new THREE.Mesh(
      new THREE.BoxGeometry(floorW, 0.2, 12.8),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 })
    );
    green.position.y = -0.1;
    green.receiveShadow = true;
    this.courseGroup.add(green);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.25 });
    for (const b of hole.boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.45, b.d), wallMat);
      m.position.set(b.x, 0.225, b.z);
      m.castShadow = true;
      this.courseGroup.add(m);
    }

    const bumperMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    for (const bm of hole.bumpers) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(bm.r, bm.r, 0.42, 24), bumperMat);
      cyl.position.set(bm.x, 0.21, bm.z);
      this.courseGroup.add(cyl);
    }

    // Cup & flagstick
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(CUP_R, CUP_R, 0.04, 24),
      new THREE.MeshBasicMaterial({ color: 0x020617 })
    );
    cup.position.set(hole.cup[0], 0.005, hole.cup[1]);
    this.courseGroup.add(cup);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a })
    );
    pole.position.set(hole.cup[0], 0.75, hole.cup[1]);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.26, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    flag.position.set(hole.cup[0] + 0.22, 1.35, hole.cup[1]);
    this.courseGroup.add(pole, flag);

    this.ballMesh.visible = true;
    this.ballMesh.position.set(this.ballPos.x, BALL_R, this.ballPos.y);
    this.updateAimVisual();
    this.emitState();
  }

  private updateAimVisual() {
    this.aimArrow.visible = !this.isMoving && !this.isOver && this.cupSunkTimer <= 0;
    this.aimArrow.position.set(this.ballPos.x, BALL_R + 0.04, this.ballPos.y);
    this.aimArrow.rotation.y = this.aimAngle;
    const scaleZ = 0.4 + this.aimPower * 1.1;
    this.aimArrow.scale.set(1, 1, scaleZ);
  }

  public override nudgeControl(dx: number, dy: number): void {
    if (this.isMoving || this.isOver) return;
    this.aimAngle -= dx * 0.14;
    this.aimPower = THREE.MathUtils.clamp(this.aimPower - dy * 0.08, 0.15, 1.0);
    this.updateAimVisual();
  }

  public override triggerPrimaryAction(): void {
    if (this.isMoving || this.isOver || this.cupSunkTimer > 0) return;
    const speed = 3.2 + this.aimPower * 12.8;
    this.ballVel.set(-Math.sin(this.aimAngle) * speed, -Math.cos(this.aimAngle) * speed);
    this.isMoving = true;
    this.strokesOnHole++;
    this.totalStrokes++;
    this.aimArrow.visible = false;
    soundEngine.playPlace('X');
    this.emitState();
  }

  protected update(delta: number): void {
    if (this.cupSunkTimer > 0) {
      this.cupSunkTimer -= delta;
      if (this.cupSunkTimer <= 0) {
        if (this.holeIndex + 1 < HOLES.length) {
          this.loadHole(this.holeIndex + 1);
        } else {
          this.isOver = true;
          soundEngine.playWin();
          this.emitState();
        }
      }
      return;
    }

    if (!this.isMoving || this.isOver) return;

    const hole = HOLES[this.holeIndex];
    const steps = 4;
    const dt = delta / steps;
    for (let s = 0; s < steps; s++) {
      this.ballPos.addScaledVector(this.ballVel, dt);
      this.ballVel.multiplyScalar(Math.pow(0.976, dt * 60));

      // Box walls
      for (const b of hole.boxes) {
        const hw = b.w / 2;
        const hd = b.d / 2;
        const cx = THREE.MathUtils.clamp(this.ballPos.x, b.x - hw, b.x + hw);
        const cz = THREE.MathUtils.clamp(this.ballPos.y, b.z - hd, b.z + hd);
        const dx = this.ballPos.x - cx;
        const dz = this.ballPos.y - cz;
        const dist = Math.hypot(dx, dz);
        if (dist < BALL_R && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          this.ballPos.x = cx + nx * (BALL_R + 0.005);
          this.ballPos.y = cz + nz * (BALL_R + 0.005);
          const vn = this.ballVel.x * nx + this.ballVel.y * nz;
          if (vn < 0) {
            this.ballVel.x -= 1.82 * vn * nx;
            this.ballVel.y -= 1.82 * vn * nz;
            soundEngine.playThud(0.12, 240);
          }
        }
      }

      // Bumpers
      for (const bm of hole.bumpers) {
        const dx = this.ballPos.x - bm.x;
        const dz = this.ballPos.y - bm.z;
        const dist = Math.hypot(dx, dz);
        const minDist = BALL_R + bm.r;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          this.ballPos.x = bm.x + nx * (minDist + 0.01);
          this.ballPos.y = bm.z + nz * (minDist + 0.01);
          const vn = this.ballVel.x * nx + this.ballVel.y * nz;
          if (vn < 0) {
            this.ballVel.x -= 2.05 * vn * nx;
            this.ballVel.y -= 2.05 * vn * nz;
            soundEngine.playPlace('O');
          }
        }
      }

      // Cup capture check
      const distCup = Math.hypot(this.ballPos.x - hole.cup[0], this.ballPos.y - hole.cup[1]);
      if (distCup < CUP_R && this.ballVel.length() < 9.5) {
        this.isMoving = false;
        this.ballVel.set(0, 0);
        this.ballMesh.visible = false;
        this.cupSunkTimer = 1.0;
        soundEngine.playWin();
        this.emitState(true);
        return;
      }
    }

    this.ballMesh.position.set(this.ballPos.x, BALL_R, this.ballPos.y);
    if (this.ballVel.length() < 0.08) {
      this.ballVel.set(0, 0);
      this.isMoving = false;
      const holeCur = HOLES[this.holeIndex];
      this.aimAngle = Math.atan2(-(holeCur.cup[0] - this.ballPos.x), -(holeCur.cup[1] - this.ballPos.y));
      this.updateAimVisual();
    }
  }

  private aimFromPointer() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(this.plane, this.planeHit)) {
      const dx = this.ballPos.x - this.planeHit.x;
      const dz = this.ballPos.y - this.planeHit.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.2) {
        this.aimAngle = Math.atan2(-dx, -dz);
        this.aimPower = THREE.MathUtils.clamp(len / 4.2, 0.15, 1.0);
        this.updateAimVisual();
      }
    }
  }

  protected onGamePointerDown(_e: PointerEvent): void {
    if (this.isMoving || this.isOver) return;
    this.draggingShot = true;
    this.aimFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    if (!this.draggingShot || this.isMoving || this.isOver) return;
    this.aimFromPointer();
  }

  protected onGamePointerUp(_e: PointerEvent): void {
    if (!this.draggingShot) return;
    this.draggingShot = false;
    this.triggerPrimaryAction();
  }

  private emitState(justSunk = false) {
    const hole = HOLES[this.holeIndex];
    const finalScore = Math.max(100, 600 - (this.totalStrokes - this.totalPar) * 60);
    this.onArcadeUpdate?.({
      gameId: 'mini-golf',
      headline: this.isOver
        ? `Course Complete! ${this.totalStrokes} Strokes (Par ${this.totalPar})`
        : justSunk
        ? `SUNK IN ${this.strokesOnHole}! (Par ${hole.par})`
        : `${hole.name} • Par ${hole.par}`,
      subline: 'Drag back from the ball & release (or press Putt / Spacebar).',
      scorePrimary: this.totalStrokes,
      scoreSecondary: this.holeIndex + 1,
      scoreLabelPrimary: 'Strokes',
      scoreLabelSecondary: 'Hole / 3',
      isGameOver: this.isOver,
      winnerText: this.isOver
        ? `Finished in ${this.totalStrokes} Strokes (Par ${this.totalPar})`
        : null,
      submitScoreValue: this.isOver ? finalScore : 0,
      controlsHint: 'Drag Back from Ball to Putt • Or Aim Arrows + Space',
      primaryActionLabel: !this.isMoving && !this.isOver ? 'Putt Ball' : undefined,
    });
  }
}
