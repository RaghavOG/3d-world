import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

const TABLE_W = 6.4;
const TABLE_L = 11.6;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const GOAL_HALF_W = 1.25;
const PUCK_R = 0.28;
const PADDLE_R = 0.44;
const WIN_SCORE = 7;

export class AirHockey3D extends BaseArcadeEngine {
  private puckMesh!: THREE.Mesh;
  private p1Mesh!: THREE.Mesh;
  private p2Mesh!: THREE.Mesh;
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
  private planeHit = new THREE.Vector3();

  private puckPos = new THREE.Vector2(0, 0);
  private puckVel = new THREE.Vector2(0, 0);
  private p1Pos = new THREE.Vector2(0, 3.6);
  private p1Prev = new THREE.Vector2(0, 3.6);
  private p1Target = new THREE.Vector2(0, 3.6);
  private p2Pos = new THREE.Vector2(0, -3.6);
  private p2Prev = new THREE.Vector2(0, -3.6);

  private scoreP1 = 0;
  private scoreP2 = 0;
  private isOver = false;
  private winner: 'P1' | 'AI' | null = null;
  private goalPause = 0;
  private keys = { left: false, right: false, up: false, down: false };

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 13.8, theta: 0, phi: Math.PI / 4.2 };
    this.setCameraTarget(0, 0, 0.3);

    this.scene.background = new THREE.Color(0x050914);

    // Table surface
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_W, 0.3, TABLE_L),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.35 })
    );
    deck.position.y = -0.15;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Center line & circle
    const centerLine = new THREE.Mesh(
      new THREE.PlaneGeometry(TABLE_W - 0.1, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.01;
    this.scene.add(centerLine);

    const circle = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.03, 40),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.01;
    this.scene.add(circle);

    // Glowing side rails + corner walls around goals
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0284c7,
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    const sideRailGeo = new THREE.BoxGeometry(0.28, 0.34, TABLE_L + 0.56);
    const leftRail = new THREE.Mesh(sideRailGeo, railMat);
    leftRail.position.set(-HALF_W - 0.14, 0.12, 0);
    const rightRail = new THREE.Mesh(sideRailGeo, railMat);
    rightRail.position.set(HALF_W + 0.14, 0.12, 0);
    this.scene.add(leftRail, rightRail);

    const endSegLen = HALF_W - GOAL_HALF_W;
    const endRailGeo = new THREE.BoxGeometry(endSegLen, 0.34, 0.28);
    [-1, 1].forEach((zSign) => {
      [-1, 1].forEach((xSign) => {
        const seg = new THREE.Mesh(endRailGeo, railMat);
        seg.position.set(xSign * (GOAL_HALF_W + endSegLen * 0.5), 0.12, zSign * (HALF_L + 0.14));
        this.scene.add(seg);
      });
      const goalStrip = new THREE.Mesh(
        new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.06, 0.12),
        new THREE.MeshBasicMaterial({ color: zSign > 0 ? 0x06b6d4 : 0xf43f5e })
      );
      goalStrip.position.set(0, 0.02, zSign * HALF_L);
      this.scene.add(goalStrip);
    });

    // Puck
    this.puckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(PUCK_R, PUCK_R, 0.14, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      })
    );
    this.puckMesh.position.y = 0.08;
    this.puckMesh.castShadow = true;
    this.scene.add(this.puckMesh);

    // Striker Paddles
    const makeStriker = (color: number) => {
      const g = new THREE.Mesh(
        new THREE.CylinderGeometry(PADDLE_R, PADDLE_R * 1.04, 0.22, 28),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.25 })
      );
      const knob = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.17, 0.22, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
      );
      knob.position.y = 0.18;
      g.add(knob);
      g.position.y = 0.12;
      g.castShadow = true;
      this.scene.add(g);
      return g;
    };
    this.p1Mesh = makeStriker(0x06b6d4);
    this.p2Mesh = makeStriker(0xf43f5e);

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
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keys.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keys.down = false;
  };

  public reset(): void {
    this.scoreP1 = 0;
    this.scoreP2 = 0;
    this.isOver = false;
    this.winner = null;
    this.resetRound(1);
    this.emitState();
  }

  private resetRound(serveDirZ: number) {
    this.puckPos.set(0, serveDirZ * 0.6);
    this.puckVel.set((Math.random() - 0.5) * 1.4, serveDirZ * 2.2);
    this.p1Pos.set(0, 4.1);
    this.p1Target.copy(this.p1Pos);
    this.p2Pos.set(0, -4.1);
    this.goalPause = 0.45;
    this.syncMeshes();
  }

  private syncMeshes() {
    this.puckMesh.position.set(this.puckPos.x, 0.08, this.puckPos.y);
    this.p1Mesh.position.set(this.p1Pos.x, 0.12, this.p1Pos.y);
    this.p2Mesh.position.set(this.p2Pos.x, 0.12, this.p2Pos.y);
  }

  public override nudgeControl(dx: number, dy: number): void {
    this.p1Target.x = THREE.MathUtils.clamp(this.p1Target.x + dx * 0.9, -HALF_W + PADDLE_R, HALF_W - PADDLE_R);
    this.p1Target.y = THREE.MathUtils.clamp(this.p1Target.y - dy * 0.9, PADDLE_R + 0.15, HALF_L - PADDLE_R);
  }

  protected update(delta: number): void {
    if (this.isOver) return;

    this.p1Prev.copy(this.p1Pos);
    this.p2Prev.copy(this.p2Pos);

    // Keyboard movement support alongside pointer/touch
    const keySpeed = 9.5;
    if (this.keys.left) this.p1Target.x -= keySpeed * delta;
    if (this.keys.right) this.p1Target.x += keySpeed * delta;
    if (this.keys.up) this.p1Target.y -= keySpeed * delta;
    if (this.keys.down) this.p1Target.y += keySpeed * delta;
    this.p1Target.x = THREE.MathUtils.clamp(this.p1Target.x, -HALF_W + PADDLE_R, HALF_W - PADDLE_R);
    this.p1Target.y = THREE.MathUtils.clamp(this.p1Target.y, PADDLE_R + 0.15, HALF_L - PADDLE_R);

    this.p1Pos.lerp(this.p1Target, Math.min(1, delta * 24));

    // AI Striker logic
    const aiSpeed = this.aiDifficulty === 'hard' ? 11.5 : this.aiDifficulty === 'medium' ? 8.2 : 5.4;
    let aiGoalX = this.puckPos.x * 0.85;
    let aiGoalZ = -4.2;
    if (this.puckPos.y < 0.2) {
      // Puck on AI side -> intercept & clear forward
      aiGoalX = this.puckPos.x;
      aiGoalZ = Math.min(-0.6, this.puckPos.y - 0.15);
    } else {
      aiGoalX = THREE.MathUtils.clamp(this.puckPos.x * 0.55, -1.6, 1.6);
      aiGoalZ = -4.3;
    }
    const dxAi = aiGoalX - this.p2Pos.x;
    const dzAi = aiGoalZ - this.p2Pos.y;
    const distAi = Math.hypot(dxAi, dzAi);
    if (distAi > 0.02) {
      const step = Math.min(distAi, aiSpeed * delta);
      this.p2Pos.x += (dxAi / distAi) * step;
      this.p2Pos.y += (dzAi / distAi) * step;
    }
    this.p2Pos.x = THREE.MathUtils.clamp(this.p2Pos.x, -HALF_W + PADDLE_R, HALF_W - PADDLE_R);
    this.p2Pos.y = THREE.MathUtils.clamp(this.p2Pos.y, -HALF_L + PADDLE_R, -PADDLE_R - 0.15);

    if (this.goalPause > 0) {
      this.goalPause -= delta;
      this.syncMeshes();
      return;
    }

    // Sub-stepped puck physics
    const subSteps = 4;
    const dt = delta / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.puckPos.addScaledVector(this.puckVel, dt);
      this.puckVel.multiplyScalar(Math.pow(0.985, dt * 60));

      // Side rail collisions
      if (this.puckPos.x < -HALF_W + PUCK_R) {
        this.puckPos.x = -HALF_W + PUCK_R;
        this.puckVel.x = Math.abs(this.puckVel.x) * 0.92;
        soundEngine.playThud(0.15, 280);
      } else if (this.puckPos.x > HALF_W - PUCK_R) {
        this.puckPos.x = HALF_W - PUCK_R;
        this.puckVel.x = -Math.abs(this.puckVel.x) * 0.92;
        soundEngine.playThud(0.15, 280);
      }

      // End walls vs Goal openings
      const inGoalMouth = Math.abs(this.puckPos.x) < GOAL_HALF_W - PUCK_R * 0.4;
      if (this.puckPos.y < -HALF_L) {
        if (inGoalMouth) {
          this.scoreP1++;
          soundEngine.playWin();
          if (this.scoreP1 >= WIN_SCORE) {
            this.isOver = true;
            this.winner = 'P1';
          } else {
            this.resetRound(-1);
          }
          this.emitState();
          return;
        } else {
          this.puckPos.y = -HALF_L + PUCK_R;
          this.puckVel.y = Math.abs(this.puckVel.y) * 0.92;
          soundEngine.playThud(0.15, 260);
        }
      } else if (this.puckPos.y > HALF_L) {
        if (inGoalMouth) {
          this.scoreP2++;
          soundEngine.playThud(0.35, 110);
          if (this.scoreP2 >= WIN_SCORE) {
            this.isOver = true;
            this.winner = 'AI';
          } else {
            this.resetRound(1);
          }
          this.emitState();
          return;
        } else {
          this.puckPos.y = HALF_L - PUCK_R;
          this.puckVel.y = -Math.abs(this.puckVel.y) * 0.92;
          soundEngine.playThud(0.15, 260);
        }
      }

      this.collideStriker(this.p1Pos, this.p1Prev, delta);
      this.collideStriker(this.p2Pos, this.p2Prev, delta);
    }

    // Clamp max puck speed
    const maxSpd = 21;
    if (this.puckVel.length() > maxSpd) {
      this.puckVel.setLength(maxSpd);
    }

    this.syncMeshes();
  }

  private collideStriker(pos: THREE.Vector2, prev: THREE.Vector2, delta: number) {
    const dx = this.puckPos.x - pos.x;
    const dy = this.puckPos.y - pos.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PUCK_R + PADDLE_R;
    if (dist < minDist) {
      const nx = dist > 0.0001 ? dx / dist : 0;
      const ny = dist > 0.0001 ? dy / dist : 1;
      this.puckPos.x = pos.x + nx * (minDist + 0.01);
      this.puckPos.y = pos.y + ny * (minDist + 0.01);

      const svx = (pos.x - prev.x) / Math.max(delta, 0.004);
      const svy = (pos.y - prev.y) / Math.max(delta, 0.004);
      const rvx = this.puckVel.x - svx;
      const rvy = this.puckVel.y - svy;
      const relNormal = rvx * nx + rvy * ny;
      if (relNormal < 0) {
        this.puckVel.x -= 1.85 * relNormal * nx;
        this.puckVel.y -= 1.85 * relNormal * ny;
      }
      // Guarantee minimum lively bounce off paddle
      this.puckVel.x += nx * 3.2;
      this.puckVel.y += ny * 3.2;
      soundEngine.playPlace('X');
    }
  }

  private updateTargetFromPointer() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.planeHit)) {
      this.p1Target.x = THREE.MathUtils.clamp(this.planeHit.x, -HALF_W + PADDLE_R, HALF_W - PADDLE_R);
      this.p1Target.y = THREE.MathUtils.clamp(this.planeHit.z, PADDLE_R + 0.15, HALF_L - PADDLE_R);
    }
  }

  protected onGamePointerDown(_e: PointerEvent): void {
    this.updateTargetFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    this.updateTargetFromPointer();
  }

  protected onGamePointerUp(_e: PointerEvent): void {}

  private emitState() {
    this.onArcadeUpdate?.({
      gameId: 'air-hockey',
      headline: this.isOver
        ? this.winner === 'P1'
          ? 'YOU WIN AIR HOCKEY!'
          : 'AI WINS MATCH!'
        : `First to ${WIN_SCORE} Goals`,
      subline: 'Move pointer / finger on your half or use WASD/Arrows to smash the puck.',
      scorePrimary: this.scoreP1,
      scoreSecondary: this.scoreP2,
      scoreLabelPrimary: 'You',
      scoreLabelSecondary: 'AI',
      isGameOver: this.isOver,
      winnerText: this.isOver ? (this.winner === 'P1' ? `Victory ${this.scoreP1} - ${this.scoreP2}!` : `AI Won ${this.scoreP2} - ${this.scoreP1}`) : null,
      submitScoreValue: this.winner === 'P1' ? 400 + (this.scoreP1 - this.scoreP2) * 50 : 0,
      controlsHint: 'Move Mouse / Touch / WASD to Control Striker',
      supportsDifficulty: true,
    });
  }
}
