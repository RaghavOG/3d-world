import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

const TABLE_W = 4.6;
const TABLE_L = 8.4;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const WIN_PTS = 11;

export class TableTennis3D extends BaseArcadeEngine {
  private ballMesh!: THREE.Mesh;
  private shadowMesh!: THREE.Mesh;
  private p1Paddle!: THREE.Group;
  private p2Paddle!: THREE.Group;
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);
  private planeHit = new THREE.Vector3();

  private ballPos = new THREE.Vector3(0, 0.6, 2.2);
  private ballVel = new THREE.Vector3(0, 0, -5);
  private p1X = 0;
  private p1TargetX = 0;
  private p1PrevX = 0;
  private p2X = 0;
  private scoreP1 = 0;
  private scoreP2 = 0;
  private isOver = false;
  private winner: 'P1' | 'AI' | null = null;
  private rally = 0;
  private serveWait = 0.5;
  private lastHitter: 'P1' | 'AI' | null = null;
  private keys = { left: false, right: false };

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 9.2, theta: 0, phi: Math.PI / 3.25 };
    this.setCameraTarget(0, 0.35, 0.8);

    this.scene.background = new THREE.Color(0x060b16);

    // Table Top
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_W, 0.14, TABLE_L),
      new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.35, metalness: 0.15 })
    );
    top.position.y = -0.07;
    top.receiveShadow = true;
    this.scene.add(top);

    // White borders & center stripe
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(0.06, TABLE_L), lineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.005;
    const edgeL = new THREE.Mesh(new THREE.PlaneGeometry(0.07, TABLE_L), lineMat);
    edgeL.rotation.x = -Math.PI / 2;
    edgeL.position.set(-HALF_W + 0.035, 0.005, 0);
    const edgeR = new THREE.Mesh(new THREE.PlaneGeometry(0.07, TABLE_L), lineMat);
    edgeR.rotation.x = -Math.PI / 2;
    edgeR.position.set(HALF_W - 0.035, 0.005, 0);
    this.scene.add(centerLine, edgeL, edgeR);

    // Net
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_W + 0.3, 0.42, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.8, roughness: 0.5 })
    );
    net.position.set(0, 0.21, 0);
    this.scene.add(net);

    // Ball & shadow
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.3, roughness: 0.25 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 16),
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.01;
    this.scene.add(this.shadowMesh);

    const makePaddle = (color: number) => {
      const g = new THREE.Group();
      const face = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.06, 24),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
      );
      face.rotation.x = Math.PI / 2;
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.35, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 })
      );
      handle.position.y = -0.5;
      g.add(face, handle);
      this.scene.add(g);
      return g;
    };
    this.p1Paddle = makePaddle(0xef4444);
    this.p2Paddle = makePaddle(0x06b6d4);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.reset();
  }

  public override destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    super.destroy();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
  };

  public reset(): void {
    this.scoreP1 = 0;
    this.scoreP2 = 0;
    this.isOver = false;
    this.winner = null;
    this.p1X = 0;
    this.p1TargetX = 0;
    this.p2X = 0;
    this.serve('P1');
    this.emitState();
  }

  private serve(server: 'P1' | 'AI') {
    this.rally = 0;
    this.serveWait = 0.55;
    this.lastHitter = server;
    if (server === 'P1') {
      this.ballPos.set(0, 0.55, HALF_L - 0.5);
      this.ballVel.set((Math.random() - 0.5) * 1.4, 3.3, -7.8);
    } else {
      this.ballPos.set(0, 0.55, -HALF_L + 0.5);
      this.ballVel.set((Math.random() - 0.5) * 1.4, 3.3, 7.8);
    }
    this.syncMeshes();
  }

  private syncMeshes() {
    this.ballMesh.position.copy(this.ballPos);
    this.shadowMesh.position.set(this.ballPos.x, 0.01, this.ballPos.z);
    this.shadowMesh.visible = Math.abs(this.ballPos.x) <= HALF_W && Math.abs(this.ballPos.z) <= HALF_L;
    this.p1Paddle.position.set(this.p1X, 0.58, HALF_L + 0.15);
    this.p2Paddle.position.set(this.p2X, 0.58, -HALF_L - 0.15);
  }

  public override nudgeControl(dx: number, _dy: number): void {
    this.p1TargetX = THREE.MathUtils.clamp(this.p1TargetX + dx * 0.9, -HALF_W + 0.35, HALF_W - 0.35);
  }

  protected update(delta: number): void {
    if (this.isOver) return;

    this.p1PrevX = this.p1X;
    if (this.keys.left) this.p1TargetX -= 8.0 * delta;
    if (this.keys.right) this.p1TargetX += 8.0 * delta;
    this.p1TargetX = THREE.MathUtils.clamp(this.p1TargetX, -HALF_W + 0.25, HALF_W - 0.25);
    this.p1X += (this.p1TargetX - this.p1X) * Math.min(1, delta * 20);

    // AI Paddle tracking
    const aiRate = this.aiDifficulty === 'hard' ? 8.5 : this.aiDifficulty === 'medium' ? 5.8 : 3.6;
    const aiGoal = THREE.MathUtils.clamp(this.ballPos.x, -HALF_W + 0.3, HALF_W - 0.3);
    const diff = aiGoal - this.p2X;
    this.p2X += Math.sign(diff) * Math.min(Math.abs(diff), aiRate * delta);

    if (this.serveWait > 0) {
      this.serveWait -= delta;
      this.syncMeshes();
      return;
    }

    // Sub-step ball motion
    this.ballVel.y -= 12.8 * delta;
    this.ballPos.addScaledVector(this.ballVel, delta);

    // Table bounce
    if (
      this.ballPos.y <= 0.11 &&
      this.ballVel.y < 0 &&
      Math.abs(this.ballPos.x) <= HALF_W &&
      Math.abs(this.ballPos.z) <= HALF_L
    ) {
      this.ballPos.y = 0.11;
      this.ballVel.y = Math.max(2.9, Math.abs(this.ballVel.y) * 0.88);
      soundEngine.playPlace('O');
    }

    // Net check
    if (Math.abs(this.ballPos.z) < 0.08 && this.ballPos.y < 0.42) {
      this.ballVel.z *= -0.4;
      this.ballPos.z = Math.sign(this.ballPos.z || 1) * 0.12;
      soundEngine.playThud(0.18, 220);
    }

    // P1 Paddle Return
    if (
      this.ballVel.z > 0 &&
      this.ballPos.z >= HALF_L - 0.25 &&
      this.ballPos.z <= HALF_L + 0.65 &&
      Math.abs(this.ballPos.x - this.p1X) <= 0.72 &&
      this.ballPos.y > -0.2 &&
      this.ballPos.y < 1.5
    ) {
      const sliceVx = (this.p1X - this.p1PrevX) / Math.max(delta, 0.008);
      const offset = (this.ballPos.x - this.p1X) * 3.5;
      this.ballVel.z = -Math.min(13.5, Math.abs(this.ballVel.z) * 1.05 + 0.6);
      this.ballVel.x = THREE.MathUtils.clamp(offset + sliceVx * 0.22, -4.4, 4.4);
      this.ballVel.y = 3.5;
      this.ballPos.z = HALF_L - 0.26;
      this.lastHitter = 'P1';
      this.rally++;
      this.p1Paddle.position.z = HALF_L - 0.05;
      soundEngine.playPlace('X');
      this.emitState();
    }

    // AI Paddle Return
    if (
      this.ballVel.z < 0 &&
      this.ballPos.z <= -HALF_L + 0.25 &&
      this.ballPos.z >= -HALF_L - 0.65 &&
      Math.abs(this.ballPos.x - this.p2X) <= 0.68 &&
      this.ballPos.y > -0.2 &&
      this.ballPos.y < 1.5
    ) {
      const aimTarget = (Math.random() - 0.5) * (HALF_W * 1.3);
      this.ballVel.z = Math.min(12.5, Math.abs(this.ballVel.z) * 1.04 + 0.4);
      this.ballVel.x = THREE.MathUtils.clamp((aimTarget - this.ballPos.x) * 0.9, -4.2, 4.2);
      this.ballVel.y = 3.4;
      this.ballPos.z = -HALF_L + 0.26;
      this.lastHitter = 'AI';
      this.rally++;
      soundEngine.playPlace('O');
      this.emitState();
    }

    // Out of bounds / Point scored
    if (this.ballPos.z > HALF_L + 1.4 || this.ballPos.y < -1.5) {
      this.scorePoint(this.lastHitter === 'P1' && Math.abs(this.ballPos.x) > HALF_W && this.ballPos.z < 0 ? 'AI' : this.ballPos.z > HALF_L ? 'AI' : 'P1');
      return;
    }
    if (this.ballPos.z < -HALF_L - 1.4) {
      this.scorePoint('P1');
      return;
    }

    this.syncMeshes();
  }

  private scorePoint(winner: 'P1' | 'AI') {
    if (winner === 'P1') {
      this.scoreP1++;
      soundEngine.playWin();
    } else {
      this.scoreP2++;
      soundEngine.playThud(0.3, 120);
    }

    if (this.scoreP1 >= WIN_PTS || this.scoreP2 >= WIN_PTS) {
      if (Math.abs(this.scoreP1 - this.scoreP2) >= 2) {
        this.isOver = true;
        this.winner = this.scoreP1 > this.scoreP2 ? 'P1' : 'AI';
        this.emitState();
        return;
      }
    }
    this.serve(winner);
    this.emitState();
  }

  private updateFromPointer() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(this.plane, this.planeHit)) {
      this.p1TargetX = THREE.MathUtils.clamp(this.planeHit.x, -HALF_W + 0.25, HALF_W - 0.25);
    }
  }

  protected onGamePointerDown(_e: PointerEvent): void {
    this.updateFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    this.updateFromPointer();
  }

  protected onGamePointerUp(_e: PointerEvent): void {}

  private emitState() {
    this.onArcadeUpdate?.({
      gameId: 'table-tennis',
      headline: this.isOver
        ? this.winner === 'P1'
          ? 'SET WON! PING-PONG CHAMP!'
          : 'AI TOOK THE SET!'
        : `First to ${WIN_PTS} (Win by 2) • Rally ${this.rally}`,
      subline: 'Move mouse, touch, or A/D keys to position paddle and slice.',
      scorePrimary: this.scoreP1,
      scoreSecondary: this.scoreP2,
      scoreLabelPrimary: 'You',
      scoreLabelSecondary: 'AI',
      isGameOver: this.isOver,
      winnerText: this.isOver ? `${this.winner === 'P1' ? 'You Won' : 'AI Won'} (${this.scoreP1}-${this.scoreP2})` : null,
      submitScoreValue: this.winner === 'P1' ? 350 + this.rally * 15 : 0,
      controlsHint: 'Move Mouse / Finger / A-D to Swing Paddle',
      supportsDifficulty: true,
    });
  }
}
