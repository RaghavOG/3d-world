import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

interface PinState {
  mesh: THREE.Group;
  x: number;
  z: number;
  vx: number;
  vz: number;
  fallen: boolean;
  tiltAngle: number;
  tiltAxisX: number;
  tiltAxisZ: number;
}

const LANE_HALF_W = 1.45;
const PIN_BASE_Z = -7.2;
const BALL_START_Z = 7.4;

export class Bowling3D extends BaseArcadeEngine {
  private pinsGroup = new THREE.Group();
  private ballMesh!: THREE.Mesh;
  private guideLine!: THREE.Mesh;
  private pins: PinState[] = [];

  private ballPos = new THREE.Vector2(0, BALL_START_Z);
  private ballVel = new THREE.Vector2(0, 0);
  private ballRolling = false;
  private spinHook = 0;
  private aimX = 0;
  private aimAngle = 0;

  private frame = 1;
  private rollInFrame = 1;
  private pinsLeftMask: boolean[] = Array(10).fill(true);
  private frameScores: string[] = [];
  private totalScore = 0;
  private settleTimer = 0;
  private lastEventText = 'Slide left/right & click Roll Ball!';
  private isOver = false;
  private bowlStartX = 0;
  private bowlStartY = 0;

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 13.5, theta: 0, phi: Math.PI / 3.1 };
    this.setCameraTarget(0, 0.3, 1.5);

    this.scene.background = new THREE.Color(0x0b0718);

    // Hardwood maple bowling lane
    const lane = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_HALF_W * 2, 0.16, 18.2),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.1 })
    );
    lane.position.y = -0.08;
    lane.receiveShadow = true;
    this.scene.add(lane);

    // Gutters
    const gutterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const gL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 18.2), gutterMat);
    gL.position.set(-LANE_HALF_W - 0.24, -0.1, 0);
    const gR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 18.2), gutterMat);
    gR.position.set(LANE_HALF_W + 0.24, -0.1, 0);
    this.scene.add(gL, gR);

    // Back pin-deck neon arch
    const arch = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_HALF_W * 2 + 1.0, 2.2, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0x7c3aed, emissiveIntensity: 0.35 })
    );
    arch.position.set(0, 1.1, -9.1);
    this.scene.add(arch);

    // Bowling Ball
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.18, metalness: 0.55 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.guideLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.08, 6.0),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    this.guideLine.rotation.x = -Math.PI / 2;
    this.guideLine.position.y = 0.02;
    this.scene.add(this.guideLine);

    this.scene.add(this.pinsGroup);
    window.addEventListener('keydown', this.onKeyDown);
    this.reset();
  }

  public override destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    super.destroy();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.ballRolling || this.isOver) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.nudgeControl(-1, 0);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.nudgeControl(1, 0);
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.triggerPrimaryAction();
    }
  };

  public reset(): void {
    this.frame = 1;
    this.rollInFrame = 1;
    this.pinsLeftMask = Array(10).fill(true);
    this.frameScores = [];
    this.totalScore = 0;
    this.isOver = false;
    this.aimX = 0;
    this.aimAngle = 0;
    this.spinHook = 0;
    this.lastEventText = 'Aim with A/D or drag on lane, then Throw!';
    this.spawnPins();
    this.readyBall();
    this.emitState();
  }

  private createPinMesh(): THREE.Group {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.65, 14), whiteMat);
    body.position.y = 0.325;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444 })
    );
    collar.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), whiteMat);
    head.position.y = 0.68;
    g.add(body, collar, head);
    return g;
  }

  private spawnPins() {
    while (this.pinsGroup.children.length > 0) {
      this.pinsGroup.remove(this.pinsGroup.children[0]);
    }
    this.pins = [];
    const rows = 4;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const cols = r + 1;
      for (let c = 0; c < cols; c++) {
        const px = (c - (cols - 1) / 2) * 0.46;
        const pz = PIN_BASE_Z - r * 0.42;
        const standing = this.pinsLeftMask[idx];
        const mesh = this.createPinMesh();
        mesh.position.set(px, 0, pz);
        mesh.visible = standing;
        this.pinsGroup.add(mesh);
        this.pins.push({
          mesh,
          x: px,
          z: pz,
          vx: 0,
          vz: 0,
          fallen: !standing,
          tiltAngle: 0,
          tiltAxisX: 0,
          tiltAxisZ: 1,
        });
        idx++;
      }
    }
  }

  private readyBall() {
    this.ballRolling = false;
    this.settleTimer = 0;
    this.ballPos.set(this.aimX, BALL_START_Z);
    this.ballVel.set(0, 0);
    this.ballMesh.position.set(this.ballPos.x, 0.26, this.ballPos.y);
    this.guideLine.visible = !this.isOver;
    this.updateGuide();
  }

  private updateGuide() {
    this.guideLine.position.set(this.aimX, 0.02, BALL_START_Z - 3.0);
    this.guideLine.rotation.y = this.aimAngle;
  }

  public override nudgeControl(dx: number, _dy: number): void {
    if (this.ballRolling || this.isOver) return;
    this.aimX = THREE.MathUtils.clamp(this.aimX + dx * 0.18, -LANE_HALF_W + 0.35, LANE_HALF_W - 0.35);
    this.aimAngle = -this.aimX * 0.08;
    this.spinHook = -this.aimX * 0.45;
    this.ballPos.x = this.aimX;
    this.ballMesh.position.x = this.aimX;
    this.updateGuide();
  }

  public override triggerPrimaryAction(): void {
    if (this.ballRolling || this.isOver) return;
    const speed = 15.5;
    this.ballVel.set(Math.sin(-this.aimAngle) * speed * 0.45, -speed);
    this.ballRolling = true;
    this.settleTimer = 2.6;
    this.guideLine.visible = false;
    soundEngine.playThud(0.25, 140);
    this.emitState();
  }

  protected update(delta: number): void {
    if (!this.ballRolling || this.isOver) return;

    this.settleTimer -= delta;
    // Slight hook curve along lane
    if (Math.abs(this.ballPos.x) < LANE_HALF_W) {
      this.ballVel.x += this.spinHook * delta;
    }
    this.ballPos.addScaledVector(this.ballVel, delta);
    this.ballMesh.position.set(this.ballPos.x, 0.26, this.ballPos.y);
    this.ballMesh.rotation.x -= Math.abs(this.ballVel.y) * delta * 2.5;

    // Gutter clamp
    if (Math.abs(this.ballPos.x) > LANE_HALF_W) {
      this.ballVel.x = 0;
    }

    // Ball-to-Pin & Pin-to-Pin collisions
    for (let i = 0; i < this.pins.length; i++) {
      const pin = this.pins[i];
      if (!pin.mesh.visible) continue;
      const dx = pin.x - this.ballPos.x;
      const dz = pin.z - this.ballPos.y;
      const d = Math.hypot(dx, dz);
      if (d < 0.39 && !pin.fallen) {
        pin.fallen = true;
        const nx = d > 0.001 ? dx / d : 0;
        const nz = d > 0.001 ? dz / d : -1;
        pin.vx = nx * 5.2 + this.ballVel.x * 0.35;
        pin.vz = nz * 5.2 + this.ballVel.y * 0.35;
        pin.tiltAxisX = nz;
        pin.tiltAxisZ = -nx;
        soundEngine.playPlace('X');
      }

      if (pin.fallen) {
        pin.x += pin.vx * delta;
        pin.z += pin.vz * delta;
        pin.vx *= 0.94;
        pin.vz *= 0.94;
        pin.tiltAngle = Math.min(Math.PI / 2, pin.tiltAngle + delta * 6.5);
        pin.mesh.position.set(pin.x, 0.12 * Math.sin(pin.tiltAngle), pin.z);
        pin.mesh.rotation.set(pin.tiltAngle * pin.tiltAxisX, 0, pin.tiltAngle * pin.tiltAxisZ);

        // Chain reaction against other standing pins
        for (let j = 0; j < this.pins.length; j++) {
          if (i === j) continue;
          const other = this.pins[j];
          if (!other.mesh.visible || other.fallen) continue;
          const odx = other.x - pin.x;
          const odz = other.z - pin.z;
          const od = Math.hypot(odx, odz);
          if (od < 0.42) {
            other.fallen = true;
            other.vx = (odx / (od || 1)) * 4.2 + pin.vx * 0.5;
            other.vz = (odz / (od || 1)) * 4.2 + pin.vz * 0.5;
            soundEngine.playPlace('O');
          }
        }
      }
    }

    if (this.ballPos.y < -9.0 || this.settleTimer <= 0) {
      this.finishRoll();
    }
  }

  private finishRoll() {
    let knockedNow = 0;
    this.pins.forEach((p, idx) => {
      if (this.pinsLeftMask[idx] && p.fallen) {
        knockedNow++;
        this.pinsLeftMask[idx] = false;
      }
    });

    const totalKnockedThisFrame = this.pinsLeftMask.filter((s) => !s).length;
    const isStrike = this.rollInFrame === 1 && totalKnockedThisFrame === 10;
    const isSpare = this.rollInFrame === 2 && totalKnockedThisFrame === 10;

    if (isStrike) {
      this.totalScore += 30;
      this.frameScores.push('X');
      this.lastEventText = `FRAME ${this.frame}: STRIKE!! (+30 pts)`;
      soundEngine.playWin();
      this.advanceFrame();
    } else if (this.rollInFrame === 1) {
      this.totalScore += knockedNow * 2;
      this.lastEventText = `Knocked ${knockedNow} pins — Roll 2!`;
      this.rollInFrame = 2;
      this.spawnPins();
      this.readyBall();
    } else {
      if (isSpare) {
        this.totalScore += knockedNow * 2 + 10;
        this.frameScores.push('/');
        this.lastEventText = `FRAME ${this.frame}: SPARE! (+bonus)`;
        soundEngine.playWin();
      } else {
        this.totalScore += knockedNow * 2;
        this.frameScores.push(String(totalKnockedThisFrame));
        this.lastEventText = `Frame ${this.frame}: ${totalKnockedThisFrame}/10 pins`;
      }
      this.advanceFrame();
    }

    this.emitState();
  }

  private advanceFrame() {
    if (this.frame >= 10) {
      this.isOver = true;
      this.ballRolling = false;
      this.guideLine.visible = false;
      return;
    }
    this.frame++;
    this.rollInFrame = 1;
    this.pinsLeftMask = Array(10).fill(true);
    this.spawnPins();
    this.readyBall();
  }

  protected onGamePointerDown(e: PointerEvent): void {
    if (this.ballRolling || this.isOver) return;
    this.bowlStartX = e.clientX;
    this.bowlStartY = e.clientY;
    this.aimFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    if (this.ballRolling || this.isOver) return;
    if (this.bowlStartX !== 0) this.aimFromPointer();
  }

  protected onGamePointerUp(e: PointerEvent): void {
    if (this.ballRolling || this.isOver) return;
    const dy = this.bowlStartY - e.clientY;
    const dx = e.clientX - this.bowlStartX;
    this.bowlStartX = 0;
    this.bowlStartY = 0;
    if (dy > 24) {
      this.spinHook = THREE.MathUtils.clamp(-dx * 0.012, -2.5, 2.5);
      this.triggerPrimaryAction();
    } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      this.triggerPrimaryAction();
    }
  }

  private aimFromPointer() {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(plane, hit)) {
      this.aimX = THREE.MathUtils.clamp(hit.x, -LANE_HALF_W + 0.35, LANE_HALF_W - 0.35);
      this.aimAngle = -this.aimX * 0.08;
      this.ballPos.x = this.aimX;
      this.ballMesh.position.x = this.aimX;
      this.updateGuide();
    }
  }

  private emitState() {
    this.onArcadeUpdate?.({
      gameId: 'bowling',
      headline: this.isOver
        ? `10 Frames Complete! Score: ${this.totalScore}`
        : `Frame ${this.frame}/10 • Roll ${this.rollInFrame}`,
      subline: this.lastEventText,
      scorePrimary: this.totalScore,
      scoreSecondary: this.frame,
      scoreLabelPrimary: 'Score',
      scoreLabelSecondary: 'Frame',
      isGameOver: this.isOver,
      winnerText: this.isOver ? `Final Bowling Score: ${this.totalScore}` : null,
      submitScoreValue: this.isOver ? Math.max(50, this.totalScore * 3) : 0,
      controlsHint: 'Aim with Mouse / A-D • Click or Flick Up / Space to Bowl',
      primaryActionLabel: !this.ballRolling && !this.isOver ? 'Roll Ball' : undefined,
    });
  }
}
