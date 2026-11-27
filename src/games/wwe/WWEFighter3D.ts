import * as THREE from 'three';
import { BaseGameEngine } from '../GameEngine';
import { VoxelAvatar } from '../world/VoxelAvatar';
import { soundEngine } from '@/lib/soundEngine';
import { GameMode } from '@/lib/types';

export interface CombatStatus {
  p1Health: number;
  p2Health: number;
  p1Energy: number;
  p2Energy: number;
  winner: 'Player 1' | 'Player 2' | null;
  mode: GameMode;
  p1Action: string;
  p2Action: string;
}

export class WWEFighter3D extends BaseGameEngine {
  public p1Avatar!: VoxelAvatar;
  public p2Avatar!: VoxelAvatar;

  // Combat Stats
  public p1Health = 100;
  public p2Health = 100;
  public p1Energy = 0;
  public p2Energy = 0;
  public winner: 'Player 1' | 'Player 2' | null = null;
  public isMatchOver = false;

  public p1Guarding = false;
  public p2Guarding = false;
  private p1ActionText = 'Ready';
  private p2ActionText = 'Ready';

  // Cooldowns
  private p1AttackCooldown = 0;
  private p2AttackCooldown = 0;

  public mode: GameMode = 'vs-ai';
  public onCombatUpdate?: (status: CombatStatus) => void;

  private ringRopes: THREE.Line[] = [];

  constructor() {
    super();
    this.spherical.radius = 11;
    this.spherical.theta = Math.PI / 4;
    this.spherical.phi = Math.PI / 3.2;
  }

  protected setupGame() {
    this.setCameraTarget(0, 1.4, 0);
    this.buildWrestlingRing();
    this.spawnFighters();
    this.setupCombatKeys();
    soundEngine.playRingBell();
    this.notifyStatus();
  }

  private buildWrestlingRing() {
    // Canvas Mat
    const matGeo = new THREE.BoxGeometry(8, 0.8, 8);
    const matMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
      metalness: 0.2,
    });
    const matMesh = new THREE.Mesh(matGeo, matMat);
    matMesh.position.y = 0.4;
    matMesh.receiveShadow = true;
    this.scene.add(matMesh);

    // Center Decal
    const ringCircleGeo = new THREE.RingGeometry(1.4, 1.6, 32);
    const ringCircleMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    const ringCircle = new THREE.Mesh(ringCircleGeo, ringCircleMat);
    ringCircle.rotation.x = -Math.PI / 2;
    ringCircle.position.y = 0.81;
    this.scene.add(ringCircle);

    // Posts & Turnbuckles
    const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.8, 16);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8 });

    const postCoords = [
      [-3.9, -3.9],
      [3.9, -3.9],
      [3.9, 3.9],
      [-3.9, 3.9],
    ];

    postCoords.forEach(([px, pz], idx) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 1.4, pz);
      post.castShadow = true;
      this.scene.add(post);

      const padGeo = new THREE.BoxGeometry(0.35, 0.4, 0.35);
      const padMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0x00f0ff : 0xf43f5e,
        roughness: 0.4,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(px * 0.94, 2.0, pz * 0.94);
      this.scene.add(pad);
    });

    // 3 Levels of Elastic Ropes
    const ropeHeights = [1.2, 1.7, 2.2];
    ropeHeights.forEach((rh, rIdx) => {
      const ropePoints = [
        new THREE.Vector3(-3.9, rh, -3.9),
        new THREE.Vector3(3.9, rh, -3.9),
        new THREE.Vector3(3.9, rh, 3.9),
        new THREE.Vector3(-3.9, rh, 3.9),
        new THREE.Vector3(-3.9, rh, -3.9),
      ];
      const ropeGeo = new THREE.BufferGeometry().setFromPoints(ropePoints);
      const ropeMat = new THREE.LineBasicMaterial({
        color: rIdx === 1 ? 0xffffff : 0xf43f5e,
        linewidth: 3,
      });
      const rope = new THREE.Line(ropeGeo, ropeMat);
      this.scene.add(rope);
      this.ringRopes.push(rope);
    });
  }

  private spawnFighters() {
    // Player 1 (Blue Champion)
    this.p1Avatar = new VoxelAvatar({
      skinColor: 0xffdbac,
      hoodieColor: 0x00f0ff,
      pantsColor: 0x0284c7,
      hairColor: 0x1e293b,
      headphoneColor: 0x00f0ff,
    });
    this.p1Avatar.group.position.set(-1.5, 0.8, 0);
    this.p1Avatar.group.rotation.y = Math.PI / 2;
    this.scene.add(this.p1Avatar.group);

    // Player 2 (Red Challenger / AI)
    this.p2Avatar = new VoxelAvatar({
      skinColor: 0xfcd34d,
      hoodieColor: 0xf43f5e,
      pantsColor: 0x991b1b,
      hairColor: 0x451a03,
      headphoneColor: 0xfbbf24,
    });
    this.p2Avatar.group.position.set(1.5, 0.8, 0);
    this.p2Avatar.group.rotation.y = -Math.PI / 2;
    this.scene.add(this.p2Avatar.group);
  }

  private setupCombatKeys() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.isMatchOver) return;

    // Player 1 Actions
    if (e.code === 'KeyJ') {
      this.triggerP1Attack('punch');
    } else if (e.code === 'KeyK') {
      this.triggerP1Attack('kick');
    } else if (e.code === 'KeyL') {
      this.p1Guarding = true;
      this.p1Avatar.setGuarding(true);
      this.p1ActionText = 'Shielding';
      this.notifyStatus();
    } else if (e.code === 'Space') {
      if (this.p1Energy >= 100) {
        this.triggerP1Attack('finisher');
      }
    }

    // P1 Movement
    if (e.code === 'KeyA') this.moveFighter(this.p1Avatar, -0.4, 0);
    if (e.code === 'KeyD') this.moveFighter(this.p1Avatar, 0.4, 0);
    if (e.code === 'KeyW') this.moveFighter(this.p1Avatar, 0, -0.4);
    if (e.code === 'KeyS') this.moveFighter(this.p1Avatar, 0, 0.4);

    // Player 2 Actions (2P Mode)
    if (this.mode === 'pass-and-play') {
      if (e.code === 'Numpad1') this.triggerP2Attack('punch');
      if (e.code === 'Numpad2') this.triggerP2Attack('kick');
      if (e.code === 'Numpad3') {
        this.p2Guarding = true;
        this.p2Avatar.setGuarding(true);
        this.p2ActionText = 'Shielding';
        this.notifyStatus();
      }
      if (e.code === 'Enter' && this.p2Energy >= 100) this.triggerP2Attack('finisher');

      if (e.code === 'ArrowLeft') this.moveFighter(this.p2Avatar, -0.4, 0);
      if (e.code === 'ArrowRight') this.moveFighter(this.p2Avatar, 0.4, 0);
      if (e.code === 'ArrowUp') this.moveFighter(this.p2Avatar, 0, -0.4);
      if (e.code === 'ArrowDown') this.moveFighter(this.p2Avatar, 0, 0.4);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyL') {
      this.p1Guarding = false;
      this.p1Avatar.setGuarding(false);
      this.p1ActionText = 'Ready';
      this.notifyStatus();
    }
    if (e.code === 'Numpad3') {
      this.p2Guarding = false;
      this.p2Avatar.setGuarding(false);
      this.p2ActionText = 'Ready';
      this.notifyStatus();
    }
  };

  public triggerP1Attack(type: 'punch' | 'kick' | 'finisher') {
    if (this.isMatchOver || this.p1AttackCooldown > 0) return;
    this.p1AttackCooldown = 0.35;

    const dist = this.p1Avatar.group.position.distanceTo(this.p2Avatar.group.position);

    if (type === 'punch') {
      this.p1Avatar.triggerPunch();
      soundEngine.playPunchWhoosh();
      this.p1ActionText = 'Fast Jab!';
      if (dist < 2.4) {
        soundEngine.playPunchHit();
        const dmg = this.p2Guarding ? 2 : 8;
        this.p2Health = Math.max(0, this.p2Health - dmg);
        this.p1Energy = Math.min(100, this.p1Energy + 15);
        this.p2Avatar.triggerHitStun();
        this.applyKnockback(this.p2Avatar, this.p1Avatar, 0.4);
      }
    } else if (type === 'kick') {
      this.p1Avatar.triggerKick();
      soundEngine.playPunchWhoosh();
      this.p1ActionText = 'Heavy Kick!';
      if (dist < 2.8) {
        soundEngine.playKickHit();
        const dmg = this.p2Guarding ? 4 : 16;
        this.p2Health = Math.max(0, this.p2Health - dmg);
        this.p1Energy = Math.min(100, this.p1Energy + 25);
        this.p2Avatar.triggerHitStun();
        this.applyKnockback(this.p2Avatar, this.p1Avatar, 0.85);
      }
    } else if (type === 'finisher') {
      this.p1Avatar.triggerFinisherAnimation();
      soundEngine.playFinisherSlam();
      this.p1ActionText = '⚡ WWE POWER SLAM!';
      this.p1Energy = 0;
      if (dist < 3.2) {
        const dmg = this.p2Guarding ? 10 : 34;
        this.p2Health = Math.max(0, this.p2Health - dmg);
        this.p2Avatar.triggerHitStun();
        this.applyKnockback(this.p2Avatar, this.p1Avatar, 1.6);
      }
    }

    this.checkWinner();
    this.notifyStatus();
  }

  public triggerP2Attack(type: 'punch' | 'kick' | 'finisher') {
    if (this.isMatchOver || this.p2AttackCooldown > 0) return;
    this.p2AttackCooldown = 0.35;

    const dist = this.p2Avatar.group.position.distanceTo(this.p1Avatar.group.position);

    if (type === 'punch') {
      this.p2Avatar.triggerPunch();
      soundEngine.playPunchWhoosh();
      this.p2ActionText = 'Jab!';
      if (dist < 2.4) {
        soundEngine.playPunchHit();
        const dmg = this.p1Guarding ? 2 : 8;
        this.p1Health = Math.max(0, this.p1Health - dmg);
        this.p2Energy = Math.min(100, this.p2Energy + 15);
        this.p1Avatar.triggerHitStun();
        this.applyKnockback(this.p1Avatar, this.p2Avatar, 0.4);
      }
    } else if (type === 'kick') {
      this.p2Avatar.triggerKick();
      soundEngine.playPunchWhoosh();
      this.p2ActionText = 'Heavy Kick!';
      if (dist < 2.8) {
        soundEngine.playKickHit();
        const dmg = this.p1Guarding ? 4 : 16;
        this.p1Health = Math.max(0, this.p1Health - dmg);
        this.p2Energy = Math.min(100, this.p2Energy + 25);
        this.p1Avatar.triggerHitStun();
        this.applyKnockback(this.p1Avatar, this.p2Avatar, 0.85);
      }
    } else if (type === 'finisher') {
      this.p2Avatar.triggerFinisherAnimation();
      soundEngine.playFinisherSlam();
      this.p2ActionText = '⚡ SUPLEX FINISHER!';
      this.p2Energy = 0;
      if (dist < 3.2) {
        const dmg = this.p1Guarding ? 10 : 34;
        this.p1Health = Math.max(0, this.p1Health - dmg);
        this.p1Avatar.triggerHitStun();
        this.applyKnockback(this.p1Avatar, this.p2Avatar, 1.6);
      }
    }

    this.checkWinner();
    this.notifyStatus();
  }

  private applyKnockback(target: VoxelAvatar, source: VoxelAvatar, force: number) {
    const dir = new THREE.Vector3().subVectors(target.group.position, source.group.position).normalize();
    dir.y = 0;
    target.group.position.addScaledVector(dir, force);
    target.group.position.x = Math.max(-3.5, Math.min(3.5, target.group.position.x));
    target.group.position.z = Math.max(-3.5, Math.min(3.5, target.group.position.z));
  }

  private moveFighter(fighter: VoxelAvatar, dx: number, dz: number) {
    fighter.group.position.x = Math.max(-3.5, Math.min(3.5, fighter.group.position.x + dx));
    fighter.group.position.z = Math.max(-3.5, Math.min(3.5, fighter.group.position.z + dz));
  }

  private checkWinner() {
    if (this.p2Health <= 0) {
      this.isMatchOver = true;
      this.winner = 'Player 1';
      soundEngine.playRingBell();
      soundEngine.playWin();
    } else if (this.p1Health <= 0) {
      this.isMatchOver = true;
      this.winner = 'Player 2';
      soundEngine.playRingBell();
      soundEngine.playDraw();
    }
  }

  private notifyStatus() {
    if (this.onCombatUpdate) {
      this.onCombatUpdate({
        p1Health: this.p1Health,
        p2Health: this.p2Health,
        p1Energy: this.p1Energy,
        p2Energy: this.p2Energy,
        winner: this.winner,
        mode: this.mode,
        p1Action: this.p1ActionText,
        p2Action: this.p2ActionText,
      });
    }
  }

  protected update(delta: number) {
    if (this.p1AttackCooldown > 0) this.p1AttackCooldown -= delta;
    if (this.p2AttackCooldown > 0) this.p2AttackCooldown -= delta;

    // Face each other front-to-front (+Z faces opponent)
    const dx = this.p2Avatar.group.position.x - this.p1Avatar.group.position.x;
    const dz = this.p2Avatar.group.position.z - this.p1Avatar.group.position.z;
    this.p1Avatar.group.rotation.y = Math.atan2(dx, dz);
    this.p2Avatar.group.rotation.y = Math.atan2(-dx, -dz);

    this.p1Avatar.update(delta, false, false, false);
    this.p2Avatar.update(delta, false, false, false);

    if (this.mode === 'vs-ai' && !this.isMatchOver) {
      this.updateCombatAi(delta);
    }
  }

  private updateCombatAi(delta: number) {
    const dist = this.p2Avatar.group.position.distanceTo(this.p1Avatar.group.position);

    if (dist > 2.0) {
      const dir = new THREE.Vector3().subVectors(this.p1Avatar.group.position, this.p2Avatar.group.position).normalize();
      this.p2Avatar.group.position.addScaledVector(dir, delta * 2.2);
    } else {
      if (this.p2AttackCooldown <= 0) {
        if (this.p2Energy >= 100) {
          this.triggerP2Attack('finisher');
        } else {
          const rand = Math.random();
          if (rand < 0.45) {
            this.triggerP2Attack('punch');
          } else if (rand < 0.75) {
            this.triggerP2Attack('kick');
          } else {
            this.p2Guarding = true;
            this.p2Avatar.setGuarding(true);
            this.p2ActionText = 'Guarding';
            setTimeout(() => {
              this.p2Guarding = false;
              this.p2Avatar.setGuarding(false);
              this.p2ActionText = 'Ready';
              this.notifyStatus();
            }, 600);
          }
        }
      }
    }
  }

  protected onGamePointerDown(_e: PointerEvent) {}
  protected onGamePointerMove(_e: PointerEvent) {}
  protected onGamePointerUp(_e: PointerEvent) {}

  public reset() {
    this.p1Health = 100;
    this.p2Health = 100;
    this.p1Energy = 0;
    this.p2Energy = 0;
    this.winner = null;
    this.isMatchOver = false;
    this.p1Guarding = false;
    this.p2Guarding = false;
    this.p1Avatar.setGuarding(false);
    this.p2Avatar.setGuarding(false);
    this.p1ActionText = 'Ready';
    this.p2ActionText = 'Ready';

    this.p1Avatar.group.position.set(-1.5, 0.8, 0);
    this.p2Avatar.group.position.set(1.5, 0.8, 0);

    soundEngine.playRingBell();
    this.notifyStatus();
  }

  public destroy() {
    super.destroy();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }
}
