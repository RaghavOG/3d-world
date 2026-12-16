import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const BOARD_R = 2.4;

interface FlyingDart {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetX: number;
  targetY: number;
}

export class Darts501_3D extends BaseArcadeEngine {
  private dartsGroup = new THREE.Group();
  private reticle!: THREE.Group;
  private p1Score = 501;
  private aiScore = 501;
  private turn: 'P1' | 'AI' = 'P1';
  private dartsLeft = 3;
  private lastThrowText = 'Line up aim & click/tap Throw!';
  private aimX = 0;
  private aimY = 0;
  private swayT = 0;
  private isOver = false;
  private winner: 'P1' | 'AI' | null = null;
  private flying: FlyingDart | null = null;
  private aiTimer = 0;

  protected setupGame(): void {
    this.enableOrbit = false;
    this.spherical = { radius: 8.6, theta: 0, phi: Math.PI / 2.08 };
    this.setCameraTarget(0, 0, 0);

    this.scene.background = new THREE.Color(0x0b0f1c);

    // Backboard wood surround
    const surround = new THREE.Mesh(
      new THREE.CylinderGeometry(BOARD_R + 0.55, BOARD_R + 0.55, 0.24, 40),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    surround.rotation.x = Math.PI / 2;
    surround.position.z = -0.15;
    this.scene.add(surround);

    // Painted sisal bristle board texture
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const cx = 256;
    const cy = 256;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 512);

    const sectorAngle = (Math.PI * 2) / 20;
    SECTORS.forEach((num, idx) => {
      const start = -Math.PI / 2 - sectorAngle / 2 + idx * sectorAngle;
      const end = start + sectorAngle;
      const even = idx % 2 === 0;

      // Single outer
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 210, start, end);
      ctx.fillStyle = even ? '#111827' : '#f8fafc';
      ctx.fill();

      // Double ring
      ctx.beginPath();
      ctx.arc(cx, cy, 200, start, end);
      ctx.arc(cx, cy, 182, end, start, true);
      ctx.fillStyle = even ? '#e11d48' : '#10b981';
      ctx.fill();

      // Triple ring
      ctx.beginPath();
      ctx.arc(cx, cy, 126, start, end);
      ctx.arc(cx, cy, 108, end, start, true);
      ctx.fillStyle = even ? '#e11d48' : '#10b981';
      ctx.fill();

      // Sector label
      const mid = (start + end) * 0.5;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), cx + Math.cos(mid) * 230, cy + Math.sin(mid) * 230);
    });

    // Outer & Inner Bullseye
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#10b981';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#e11d48';
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(BOARD_R, 48),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })
    );
    face.position.z = 0;
    this.scene.add(face);

    // Reticle overlay
    this.reticle = new THREE.Group();
    const outerRet = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.17, 24),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide })
    );
    const dotRet = new THREE.Mesh(
      new THREE.CircleGeometry(0.04, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    this.reticle.add(outerRet, dotRet);
    this.reticle.position.z = 0.05;
    this.scene.add(this.reticle);

    this.scene.add(this.dartsGroup);
    window.addEventListener('keydown', this.onKeyDown);
    this.reset();
  }

  public override destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    super.destroy();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.triggerPrimaryAction();
    }
  };

  public reset(): void {
    this.clearDarts();
    this.p1Score = 501;
    this.aiScore = 501;
    this.turn = 'P1';
    this.dartsLeft = 3;
    this.isOver = false;
    this.winner = null;
    this.flying = null;
    this.aimX = 0;
    this.aimY = 0;
    this.lastThrowText = 'Aim with mouse/touch (target T20 at top!) & throw.';
    this.emitState();
  }

  private clearDarts() {
    while (this.dartsGroup.children.length > 0) {
      const ch = this.dartsGroup.children[0];
      this.dartsGroup.remove(ch);
    }
  }

  private createDartMesh(isAi: boolean): THREE.Group {
    const g = new THREE.Group();
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.02, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 })
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.09;

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: isAi ? 0xf43f5e : 0x06b6d4, metalness: 0.5, roughness: 0.25 })
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.16;

    const flight = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshStandardMaterial({ color: isAi ? 0xfb7185 : 0xfacc15, roughness: 0.4 })
    );
    flight.position.z = 0.42;
    g.add(tip, barrel, flight);
    return g;
  }

  public override triggerPrimaryAction(): void {
    if (this.isOver || this.turn !== 'P1' || this.flying) return;
    const swayX = Math.sin(this.swayT * 2.2) * 0.16;
    const swayY = Math.cos(this.swayT * 2.9) * 0.16;
    this.launchDart(this.aimX + swayX, this.aimY + swayY, false);
  }

  private launchDart(tx: number, ty: number, isAi: boolean) {
    const mesh = this.createDartMesh(isAi);
    const start = new THREE.Vector3(tx * 0.25, -0.5, 5.5);
    mesh.position.copy(start);
    this.dartsGroup.add(mesh);
    this.flying = {
      mesh,
      pos: start.clone(),
      vel: new THREE.Vector3((tx - start.x) * 3.8, (ty - start.y) * 3.8, -5.5 * 3.8),
      targetX: tx,
      targetY: ty,
    };
    soundEngine.playPlace(isAi ? 'O' : 'X');
  }

  private scoreAt(x: number, y: number): { points: number; label: string } {
    // Convert meters on 2.4m board face to 0..256 canvas pixels
    const pxRadius = (Math.hypot(x, y) / BOARD_R) * 256;
    if (pxRadius <= 10) return { points: 50, label: 'BULLSEYE 50!' };
    if (pxRadius <= 24) return { points: 25, label: 'Outer Bull 25' };
    if (pxRadius > 200) return { points: 0, label: 'MISS (0)' };

    // Canvas y+ is down; 3D y+ is up
    let angle = Math.atan2(-y, x) + Math.PI / 2;
    while (angle < 0) angle += Math.PI * 2;
    const sectorSize = (Math.PI * 2) / 20;
    const idx = Math.floor(((angle + sectorSize / 2) % (Math.PI * 2)) / sectorSize);
    const base = SECTORS[idx];

    if (pxRadius >= 182 && pxRadius <= 200) return { points: base * 2, label: `D${base} (${base * 2})` };
    if (pxRadius >= 108 && pxRadius <= 126) return { points: base * 3, label: `T${base} (${base * 3})` };
    return { points: base, label: `${base}` };
  }

  private resolveHit(x: number, y: number) {
    const { points, label } = this.scoreAt(x, y);
    if (this.turn === 'P1') {
      const next = this.p1Score - points;
      if (next < 0) {
        this.lastThrowText = `BUST! (${label} too high) — turn passes`;
        soundEngine.playThud(0.25, 110);
        this.dartsLeft = 0;
      } else {
        this.p1Score = next;
        this.lastThrowText = `You hit ${label}!`;
        if (this.p1Score === 0) {
          this.isOver = true;
          this.winner = 'P1';
          soundEngine.playWin();
          this.emitState();
          return;
        }
        this.dartsLeft--;
      }
      if (this.dartsLeft <= 0) {
        this.turn = 'AI';
        this.dartsLeft = 3;
        this.aiTimer = 0.75;
        this.clearDarts();
      }
    } else {
      const next = this.aiScore - points;
      if (next < 0) {
        this.lastThrowText = `AI BUSTS (${label})!`;
        this.dartsLeft = 0;
      } else {
        this.aiScore = next;
        this.lastThrowText = `AI hit ${label}`;
        if (this.aiScore === 0) {
          this.isOver = true;
          this.winner = 'AI';
          soundEngine.playThud(0.35, 100);
          this.emitState();
          return;
        }
        this.dartsLeft--;
      }
      if (this.dartsLeft <= 0) {
        this.turn = 'P1';
        this.dartsLeft = 3;
        this.clearDarts();
      } else {
        this.aiTimer = 0.65;
      }
    }
    this.emitState();
  }

  protected update(delta: number): void {
    this.swayT += delta;
    if (this.turn === 'P1' && !this.isOver) {
      const swayX = Math.sin(this.swayT * 2.2) * 0.16;
      const swayY = Math.cos(this.swayT * 2.9) * 0.16;
      this.reticle.visible = true;
      this.reticle.position.set(this.aimX + swayX, this.aimY + swayY, 0.05);
    } else {
      this.reticle.visible = false;
    }

    if (this.flying) {
      this.flying.pos.addScaledVector(this.flying.vel, delta);
      this.flying.mesh.position.copy(this.flying.pos);
      if (this.flying.pos.z <= 0.02) {
        const hitX = this.flying.targetX;
        const hitY = this.flying.targetY;
        this.flying.mesh.position.set(hitX, hitY, 0.02);
        this.flying = null;
        this.resolveHit(hitX, hitY);
      }
      return;
    }

    if (!this.isOver && this.turn === 'AI') {
      this.aiTimer -= delta;
      if (this.aiTimer <= 0) {
        // Aim at T20 (top, y ~ 1.09m) or exact finish
        const spread = this.aiDifficulty === 'hard' ? 0.12 : this.aiDifficulty === 'medium' ? 0.28 : 0.52;
        const ty = this.aiScore <= 50 ? 0 : 1.09;
        const tx = (Math.random() - 0.5) * spread * 2;
        const jitterY = ty + (Math.random() - 0.5) * spread * 2;
        this.launchDart(tx, jitterY, true);
      }
    }
  }

  private updateAimFromPointer() {
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(plane, hit)) {
      this.aimX = THREE.MathUtils.clamp(hit.x, -BOARD_R * 0.9, BOARD_R * 0.9);
      this.aimY = THREE.MathUtils.clamp(hit.y, -BOARD_R * 0.9, BOARD_R * 0.9);
    }
  }

  protected onGamePointerDown(_e: PointerEvent): void {
    this.updateAimFromPointer();
  }

  protected onGamePointerMove(_e: PointerEvent): void {
    this.updateAimFromPointer();
  }

  protected onGamePointerUp(_e: PointerEvent): void {
    this.updateAimFromPointer();
    if (this.turn === 'P1') this.triggerPrimaryAction();
  }

  private emitState() {
    this.onArcadeUpdate?.({
      gameId: 'darts-501',
      headline: this.isOver
        ? this.winner === 'P1'
          ? 'CHECKOUT! YOU WIN 501!'
          : 'AI CHECKED OUT FIRST!'
        : `${this.turn === 'P1' ? 'Your Turn' : 'AI Turn'} • ${this.dartsLeft} Dart${this.dartsLeft === 1 ? '' : 's'} Left`,
      subline: this.lastThrowText,
      scorePrimary: this.p1Score,
      scoreSecondary: this.aiScore,
      scoreLabelPrimary: 'You Left',
      scoreLabelSecondary: 'AI Left',
      isGameOver: this.isOver,
      winnerText: this.isOver ? (this.winner === 'P1' ? 'Darts 501 Champion!' : 'AI Won Darts 501') : null,
      submitScoreValue: this.winner === 'P1' ? 501 : 0,
      controlsHint: 'Aim on Board & Click / Tap / Space to Throw',
      supportsDifficulty: true,
      primaryActionLabel: !this.isOver && this.turn === 'P1' ? 'Throw Dart' : undefined,
    });
  }
}
