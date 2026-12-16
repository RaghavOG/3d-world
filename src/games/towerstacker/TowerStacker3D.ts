import * as THREE from 'three';
import { BaseArcadeEngine } from '../ArcadeTypes';
import { soundEngine } from '@/lib/soundEngine';

interface StackLayer {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  w: number;
  d: number;
}

interface FallingDebris {
  mesh: THREE.Mesh;
  vy: number;
  vx: number;
  vz: number;
  rotSpeedX: number;
  rotSpeedZ: number;
}

const BLOCK_HEIGHT = 0.52;
const INITIAL_SIZE = 3.4;

export class TowerStacker3D extends BaseArcadeEngine {
  private towerGroup = new THREE.Group();
  private debrisGroup = new THREE.Group();
  private layers: StackLayer[] = [];
  private debris: FallingDebris[] = [];
  private activeMesh: THREE.Mesh | null = null;
  private activeW = INITIAL_SIZE;
  private activeD = INITIAL_SIZE;
  private activeX = 0;
  private activeZ = 0;
  private moveAxis: 'x' | 'z' = 'x';
  private moveDir = 1;
  private comboStreak = 0;
  private bestScore = 0;
  private score = 0;
  private isOver = false;
  private cameraTargetY = 1.5;
  private pointerDownPos = { x: 0, y: 0 };

  protected setupGame(): void {
    this.enableOrbit = true;
    this.spherical = { radius: 11, theta: Math.PI / 4, phi: Math.PI / 3.1 };
    this.minRadius = 7;
    this.maxRadius = 24;

    this.scene.background = new THREE.Color(0x090d1a);
    this.scene.fog = new THREE.FogExp2(0x090d1a, 0.025);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 9, 0.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7, metalness: 0.25 })
    );
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.4, 48),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.scene.add(this.towerGroup);
    this.scene.add(this.debrisGroup);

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
      this.placeActiveBlock();
    }
  };

  private makeLayerColor(level: number): THREE.Color {
    const hue = ((level * 18) % 360) / 360;
    return new THREE.Color().setHSL(hue, 0.78, 0.56);
  }

  public reset(): void {
    this.clearGroup(this.towerGroup);
    this.clearGroup(this.debrisGroup);
    this.layers = [];
    this.debris = [];
    this.activeMesh = null;
    this.score = 0;
    this.comboStreak = 0;
    this.isOver = false;
    this.moveAxis = 'x';
    this.moveDir = 1;
    this.cameraTargetY = 1.5;
    this.setCameraTarget(0, this.cameraTargetY, 0);

    // Base pedestal block
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(INITIAL_SIZE, BLOCK_HEIGHT, INITIAL_SIZE),
      new THREE.MeshStandardMaterial({ color: this.makeLayerColor(0), roughness: 0.3, metalness: 0.15 })
    );
    baseMesh.position.set(0, BLOCK_HEIGHT * 0.5, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.towerGroup.add(baseMesh);
    this.layers.push({ mesh: baseMesh, x: 0, z: 0, w: INITIAL_SIZE, d: INITIAL_SIZE });

    this.spawnNextSlider();
    this.emitState();
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      const child = g.children[0] as THREE.Mesh;
      g.remove(child);
      child.geometry?.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material?.dispose();
    }
  }

  private spawnNextSlider() {
    const top = this.layers[this.layers.length - 1];
    const level = this.layers.length;
    this.moveAxis = level % 2 === 1 ? 'x' : 'z';
    this.moveDir = level % 4 < 2 ? 1 : -1;
    this.activeW = top.w;
    this.activeD = top.d;
    const spawnOffset = -4.2 * this.moveDir;
    this.activeX = this.moveAxis === 'x' ? top.x + spawnOffset : top.x;
    this.activeZ = this.moveAxis === 'z' ? top.z + spawnOffset : top.z;

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.activeW, BLOCK_HEIGHT, this.activeD),
      new THREE.MeshStandardMaterial({
        color: this.makeLayerColor(level),
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    mesh.position.set(this.activeX, BLOCK_HEIGHT * (level + 0.5), this.activeZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.towerGroup.add(mesh);
    this.activeMesh = mesh;
    this.cameraTargetY = Math.max(1.5, level * BLOCK_HEIGHT);
  }

  public override triggerPrimaryAction(): void {
    this.placeActiveBlock();
  }

  private placeActiveBlock() {
    if (this.isOver || !this.activeMesh) return;

    const top = this.layers[this.layers.length - 1];
    const level = this.layers.length;
    const y = BLOCK_HEIGHT * (level + 0.5);
    const snapTolerance = 0.14;

    if (this.moveAxis === 'x') {
      const delta = this.activeX - top.x;
      if (Math.abs(delta) <= snapTolerance) {
        // Perfect snap!
        this.activeX = top.x;
        this.comboStreak++;
        if (this.comboStreak >= 3) {
          this.activeW = Math.min(INITIAL_SIZE, this.activeW + 0.16);
        }
        soundEngine.playWin();
      } else {
        this.comboStreak = 0;
        const overlap = top.w - Math.abs(delta);
        if (overlap <= 0.05) {
          this.spawnDebris(this.activeX, y, this.activeZ, this.activeW, this.activeD, Math.sign(delta) || 1, 0);
          this.towerGroup.remove(this.activeMesh);
          this.activeMesh.geometry.dispose();
          this.activeMesh = null;
          this.finishGame();
          return;
        }
        const cutSize = top.w - overlap;
        const cutCenter = this.activeX + (delta > 0 ? overlap * 0.5 : -overlap * 0.5);
        this.spawnDebris(cutCenter, y, this.activeZ, cutSize, this.activeD, Math.sign(delta), 0);
        this.activeW = overlap;
        this.activeX = top.x + delta * 0.5;
        soundEngine.playPlace('X');
      }
    } else {
      const delta = this.activeZ - top.z;
      if (Math.abs(delta) <= snapTolerance) {
        this.activeZ = top.z;
        this.comboStreak++;
        if (this.comboStreak >= 3) {
          this.activeD = Math.min(INITIAL_SIZE, this.activeD + 0.16);
        }
        soundEngine.playWin();
      } else {
        this.comboStreak = 0;
        const overlap = top.d - Math.abs(delta);
        if (overlap <= 0.05) {
          this.spawnDebris(this.activeX, y, this.activeZ, this.activeW, this.activeD, 0, Math.sign(delta) || 1);
          this.towerGroup.remove(this.activeMesh);
          this.activeMesh.geometry.dispose();
          this.activeMesh = null;
          this.finishGame();
          return;
        }
        const cutSize = top.d - overlap;
        const cutCenter = this.activeZ + (delta > 0 ? overlap * 0.5 : -overlap * 0.5);
        this.spawnDebris(this.activeX, y, cutCenter, this.activeW, cutSize, 0, Math.sign(delta));
        this.activeD = overlap;
        this.activeZ = top.z + delta * 0.5;
        soundEngine.playPlace('O');
      }
    }

    // Replace active mesh cleanly with trimmed dimensions
    const color = this.makeLayerColor(level);
    this.towerGroup.remove(this.activeMesh);
    this.activeMesh.geometry.dispose();
    const placed = new THREE.Mesh(
      new THREE.BoxGeometry(this.activeW, BLOCK_HEIGHT, this.activeD),
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.25,
        metalness: 0.2,
        emissive: this.comboStreak > 0 ? color : new THREE.Color(0x000000),
        emissiveIntensity: this.comboStreak > 0 ? 0.25 : 0,
      })
    );
    placed.position.set(this.activeX, y, this.activeZ);
    placed.castShadow = true;
    placed.receiveShadow = true;
    this.towerGroup.add(placed);

    this.layers.push({ mesh: placed, x: this.activeX, z: this.activeZ, w: this.activeW, d: this.activeD });
    this.score += 10 + this.comboStreak * 5;
    if (this.score > this.bestScore) this.bestScore = this.score;

    this.spawnNextSlider();
    this.emitState();
  }

  private spawnDebris(x: number, y: number, z: number, w: number, d: number, dirX: number, dirZ: number) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.05, w), BLOCK_HEIGHT, Math.max(0.05, d)),
      new THREE.MeshStandardMaterial({
        color: this.makeLayerColor(this.layers.length),
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.debrisGroup.add(mesh);
    this.debris.push({
      mesh,
      vy: 0,
      vx: dirX * 1.8,
      vz: dirZ * 1.8,
      rotSpeedX: dirZ * 3.5,
      rotSpeedZ: -dirX * 3.5,
    });
  }

  private finishGame() {
    this.isOver = true;
    soundEngine.playThud(0.45, 95);
    this.emitState();
  }

  protected update(delta: number): void {
    // Smooth camera climb
    this.target.y += (this.cameraTargetY - this.target.y) * Math.min(1, delta * 5);
    this.updateCameraOrbit();

    if (!this.isOver && this.activeMesh) {
      const speed = Math.min(8.2, 3.2 + this.layers.length * 0.14);
      const top = this.layers[this.layers.length - 1];
      if (this.moveAxis === 'x') {
        this.activeX += this.moveDir * speed * delta;
        if (this.activeX > top.x + 4.3) {
          this.activeX = top.x + 4.3;
          this.moveDir = -1;
        } else if (this.activeX < top.x - 4.3) {
          this.activeX = top.x - 4.3;
          this.moveDir = 1;
        }
        this.activeMesh.position.x = this.activeX;
      } else {
        this.activeZ += this.moveDir * speed * delta;
        if (this.activeZ > top.z + 4.3) {
          this.activeZ = top.z + 4.3;
          this.moveDir = -1;
        } else if (this.activeZ < top.z - 4.3) {
          this.activeZ = top.z - 4.3;
          this.moveDir = 1;
        }
        this.activeMesh.position.z = this.activeZ;
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const item = this.debris[i];
      item.vy -= 18 * delta;
      item.mesh.position.x += item.vx * delta;
      item.mesh.position.y += item.vy * delta;
      item.mesh.position.z += item.vz * delta;
      item.mesh.rotation.x += item.rotSpeedX * delta;
      item.mesh.rotation.z += item.rotSpeedZ * delta;
      if (item.mesh.position.y < -10) {
        this.debrisGroup.remove(item.mesh);
        item.mesh.geometry.dispose();
        this.debris.splice(i, 1);
      }
    }
  }

  protected onGamePointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  protected onGamePointerMove(_e: PointerEvent): void {}

  protected onGamePointerUp(e: PointerEvent): void {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved < 8) {
      this.placeActiveBlock();
    }
  }

  private emitState() {
    const floors = Math.max(0, this.layers.length - 1);
    this.onArcadeUpdate?.({
      gameId: 'tower-stacker',
      headline: this.isOver
        ? `Tower Collapsed at Floor ${floors}!`
        : this.comboStreak > 0
        ? `Floor ${floors + 1} • PERFECT x${this.comboStreak}!`
        : `Floor ${floors + 1} • Slice & Stack`,
      subline: 'Tap screen, Spacebar, or Drop button when aligned.',
      scorePrimary: this.score,
      scoreSecondary: this.bestScore,
      scoreLabelPrimary: 'Score',
      scoreLabelSecondary: 'Best',
      isGameOver: this.isOver,
      winnerText: this.isOver ? `Tower Height: ${floors} Floors (${this.score} pts)` : null,
      submitScoreValue: this.isOver ? this.score : 0,
      controlsHint: 'Click / Tap / Space to Drop • Drag to Orbit 3D Tower',
      primaryActionLabel: this.isOver ? undefined : 'Drop Block',
    });
  }
}
