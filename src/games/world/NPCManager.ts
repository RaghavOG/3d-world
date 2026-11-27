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
  group: THREE.Group;
}

export class NPCManager {
  private scene: THREE.Scene;
  public npcs: WorldNPC[] = [];
  public currentNearbyNpc: WorldNPC | null = null;
  public onNpcProximityChange?: (npc: WorldNPC | null) => void;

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
        dialogue: 'Welcome to the city! Drive north to reach the Colosseum, or take the west avenue to explore the Financial District & Arcades.',
        avatarConfig: {
          hoodieColor: 0x06b6d4, // Cyan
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
        dialogue: 'Step inside the WrestleColosseum! Heavy jabs, dropkicks, and finisher slams await you in the 3D ring.',
        actionLabel: 'Enter WWE Colosseum',
        actionGameId: 'wwe-fighters',
        avatarConfig: {
          hoodieColor: 0xef4444, // Crimson Red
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
        dialogue: 'Think you can beat the tactical AI in 3D Tic-Tac-Toe? Step inside to put your skills to the test!',
        actionLabel: 'Enter Cyber Arcade',
        actionGameId: 'tictactoe-3d',
        avatarConfig: {
          hoodieColor: 0x3b82f6, // Royal Blue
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
        dialogue: 'Connect 4 with full 3D gravity-dropping checkers! Block the AI before it forms a winning line.',
        actionLabel: 'Enter Connect 4',
        actionGameId: 'connect4-3d',
        avatarConfig: {
          hoodieColor: 0xec4899, // Vibrant Magenta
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
        pos: new THREE.Vector3(-16.5, 0, 28.0),
        rotY: Math.PI / 2,
        dialogue: 'Patience and foresight win matches. The Grand Chess Pavilion is preparing for upcoming championship play!',
        avatarConfig: {
          hoodieColor: 0xf59e0b, // Gold
          pantsColor: 0x1e293b,
          hairColor: 0x09090b,
          headphoneColor: 0xa855f7,
        },
      },
      {
        id: 'leo-billiards',
        name: 'Leo',
        title: 'Sports & Billiards Host',
        district: 'Billiards & Bowling Club',
        pos: new THREE.Vector3(16.5, 0, 28.0),
        rotY: -Math.PI / 2,
        dialogue: 'Welcome to the Billiards & Bowling lounge! Precision shots and trick bounces are being prepared for play.',
        avatarConfig: {
          hoodieColor: 0x8b5cf6, // Purple
          pantsColor: 0x0f172a,
          hairColor: 0x3f3f46,
          headphoneColor: 0x10b981,
        },
      },
    ];

    npcConfigs.forEach((cfg) => {
      const group = new THREE.Group();
      group.position.copy(cfg.pos);
      group.rotation.y = cfg.rotY;

      const avatar = new VoxelAvatar(cfg.avatarConfig);
      group.add(avatar.group);

      // Create floating 3D Nameplate Canvas Texture
      const nameplate = this.createNameplate(cfg.name, cfg.title);
      nameplate.position.set(0, 2.15, 0);
      group.add(nameplate);

      // Subtle glowing standing circle on floor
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
        group,
      });
    });
  }

  private createNameplate(name: string, title: string): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;

    // Rounded background box
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 80, 16);
    ctx.fill();
    ctx.stroke();

    // Name text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 42);

    // Title text
    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 16px sans-serif';
    ctx.fillText(title, 128, 70);

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(1.6, 0.6);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    return mesh;
  }

  public update(delta: number, playerPos: THREE.Vector3, cameraPos: THREE.Vector3) {
    let closestNpc: WorldNPC | null = null;
    let minDistance = 5.5; // Interaction distance

    for (const npc of this.npcs) {
      // Billboarding nameplate to face camera
      const nameplate = npc.group.children.find((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.PlaneGeometry);
      if (nameplate) {
        nameplate.lookAt(cameraPos);
      }

      // Check distance to player
      const dist = playerPos.distanceTo(npc.position);
      if (dist < minDistance) {
        minDistance = dist;
        closestNpc = npc;

        // Subtly turn NPC head towards player
        const dx = playerPos.x - npc.position.x;
        const dz = playerPos.z - npc.position.z;
        const targetAngle = Math.atan2(dx, dz) - npc.rotationY;
        npc.avatar.headGroup.rotation.y = THREE.MathUtils.clamp(targetAngle, -Math.PI / 4, Math.PI / 4);
      } else {
        npc.avatar.headGroup.rotation.y = THREE.MathUtils.lerp(npc.avatar.headGroup.rotation.y, 0, delta * 4);
      }

      // Subtle idle breathing
      npc.avatar.torsoGroup.position.y = 0.85 + Math.sin(Date.now() * 0.003 + npc.position.x) * 0.015;
    }

    if (closestNpc !== this.currentNearbyNpc) {
      this.currentNearbyNpc = closestNpc;
      if (this.onNpcProximityChange) {
        this.onNpcProximityChange(closestNpc);
      }
    }
  }

  public dispose() {
    this.npcs.forEach((npc) => {
      this.scene.remove(npc.group);
    });
    this.npcs = [];
  }
}
