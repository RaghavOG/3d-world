import * as THREE from 'three';
import { VoxelAvatar } from './VoxelAvatar';
import { VoxelVehicle } from './VoxelVehicle';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { CAR_SPECS, CarSpec } from './physics/CarSpecs';
import { WorldRoadLane } from './traffic/TrafficVehicle';
import { GameId } from '@/lib/types';
import { soundEngine } from '@/lib/soundEngine';

export type RivalMode = 'car' | 'fighter' | 'on_foot';

export interface RivalSnapshot {
  id: string;
  name: string;
  mode: RivalMode;
  x: number;
  z: number;
  yaw: number;
  speedKmh: number;
  health: number;
  energy: number;
  targetLabel: string | null;
  vehicleName: string | null;
}

export interface RaceSnapshot {
  rivalId: string;
  rivalName: string;
  stationId: GameId;
  stationTitle: string;
  finishX: number;
  finishZ: number;
  playerDistM: number;
  rivalDistM: number;
  leader: 'player' | 'rival' | 'tied';
  winner: 'player' | 'rival' | null;
}

interface RivalEntity {
  id: string;
  name: string;
  mode: RivalMode;
  group: THREE.Group;
  avatar: VoxelAvatar;
  vehicle: VoxelVehicle | null;
  spec: CarSpec | null;
  nameplate: THREE.Mesh;
  position: THREE.Vector3;
  rotationY: number;
  speed: number;
  health: number;
  energy: number;
  actionText: string;
  targetPos: THREE.Vector3 | null;
  targetLabel: string | null;
  autoGoal: boolean;
  activeLane: WorldRoadLane | null;
  followPlayer: boolean;
  manualThrottle: number;
  manualSteer: number;
  manualTimer: number;
  walkDir: THREE.Vector2;
  walkSprint: boolean;
  walkTimer: number;
  knockVel: THREE.Vector3;
  attackCooldown: number;
}

export class RivalAgentManager {
  private scene: THREE.Scene;
  public rivals: Map<string, RivalEntity> = new Map();
  public spectatedRivalId: string | null = null;
  public activeRace: {
    rivalId: string;
    stationId: GameId;
    stationTitle: string;
    finishPos: THREE.Vector3;
    winner: 'player' | 'rival' | null;
    beaconGroup: THREE.Group;
  } | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  private createRivalNameplate(name: string, mode: RivalMode, hp: number): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 288;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = 'rgba(15, 10, 32, 0.92)';
    ctx.strokeStyle = '#d946ef';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, 276, 84, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f0abfc';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    const tag = mode === 'car' ? 'AI RIVAL RACER' : 'AI RIVAL AGENT';
    ctx.fillText(tag, 144, 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(name, 144, 56);

    // Health bar strip
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(36, 68, 216, 10);
    ctx.fillStyle = hp > 45 ? '#22d3ee' : '#f43f5e';
    ctx.fillRect(36, 68, Math.round(2.16 * Math.max(0, Math.min(100, hp))), 10);

    const texture = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(2.1, 0.7);
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.canvas = canvas;
    mesh.userData.texture = texture;
    mesh.userData.lastHp = hp;
    mesh.userData.lastMode = mode;
    mesh.userData.lastName = name;
    return mesh;
  }

  private refreshNameplate(r: RivalEntity) {
    const ud = r.nameplate.userData;
    if (ud.lastHp === Math.round(r.health) && ud.lastMode === r.mode && ud.lastName === r.name) return;
    const canvas = ud.canvas as HTMLCanvasElement | undefined;
    const texture = ud.texture as THREE.CanvasTexture | undefined;
    if (!canvas || !texture) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(15, 10, 32, 0.92)';
    ctx.strokeStyle = '#d946ef';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(6, 6, 276, 84, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f0abfc';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(r.mode === 'car' ? 'AI RIVAL RACER' : 'AI RIVAL AGENT', 144, 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(r.name, 144, 56);

    const hp = Math.max(0, Math.min(100, Math.round(r.health)));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(36, 68, 216, 10);
    ctx.fillStyle = hp > 45 ? '#22d3ee' : '#f43f5e';
    ctx.fillRect(36, 68, Math.round(2.16 * hp), 10);

    texture.needsUpdate = true;
    ud.lastHp = hp;
    ud.lastMode = r.mode;
    ud.lastName = r.name;
  }

  public possessRival(opts: {
    rivalId?: string;
    name?: string;
    mode?: RivalMode;
    vehicleId?: string;
    x?: number;
    z?: number;
    playerPos: THREE.Vector3;
    playerYaw: number;
  }): RivalSnapshot {
    const id = (opts.rivalId || 'nova-ai').trim();
    const name = (opts.name || 'Nova-AI').trim();
    const mode: RivalMode = opts.mode || 'car';

    // Remove existing rival of same id if re-possessing cleanly
    if (this.rivals.has(id)) {
      this.releaseRival(id);
    }

    const spawnX =
      typeof opts.x === 'number'
        ? opts.x
        : opts.playerPos.x + Math.sin(opts.playerYaw + Math.PI * 0.5) * 6.5;
    const spawnZ =
      typeof opts.z === 'number'
        ? opts.z
        : opts.playerPos.z + Math.cos(opts.playerYaw + Math.PI * 0.5) * 6.5;

    const group = new THREE.Group();
    const position = new THREE.Vector3(spawnX, 0, spawnZ);
    group.position.copy(position);

    const avatar = new VoxelAvatar({
      hoodieColor: 0xd946ef,
      pantsColor: 0x0f172a,
      hairColor: 0x18181b,
      headphoneColor: 0x22d3ee,
    });

    let vehicle: VoxelVehicle | null = null;
    let spec: CarSpec | null = null;

    if (mode === 'car') {
      spec =
        CAR_SPECS.find((c) => c.id === opts.vehicleId) ||
        CAR_SPECS.find((c) => c.id === 'hyper-gt') ||
        CAR_SPECS[0];
      vehicle = new VoxelVehicle(spec.color, { enableSpotLights: false, skipProcedural: true });
      vehicle.maxSpeed = spec.maxSpeed;

      const loader = AssetLoader.getInstance();
      const assetKey = spec.modelKey || ASSET_KEYS.RACE_FUTURE;
      const glb = loader.cloneModel(assetKey);
      if (glb) vehicle.setCustomModel(glb, spec.modelLength ?? 4.5, assetKey);

      avatar.setSittingPose(true);
      avatar.group.position.set(0, 0.28, -0.15);
      vehicle.group.add(avatar.group);
      group.add(vehicle.group);
    } else {
      group.add(avatar.group);
    }

    const nameplate = this.createRivalNameplate(name, mode, 100);
    nameplate.position.set(0, mode === 'car' ? 2.65 : 2.25, 0);
    group.add(nameplate);

    // Neon ground ring to distinguish AI rivals immediately
    const ringGeo = new THREE.RingGeometry(mode === 'car' ? 2.1 : 0.65, mode === 'car' ? 2.45 : 0.85, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd946ef,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    this.scene.add(group);

    const rival: RivalEntity = {
      id,
      name,
      mode,
      group,
      avatar,
      vehicle,
      spec,
      nameplate,
      position,
      rotationY: opts.playerYaw,
      speed: 0,
      health: 100,
      energy: 40,
      actionText: 'Ready',
      targetPos: null,
      targetLabel: null,
      autoGoal: false,
      activeLane: null,
      followPlayer: false,
      manualThrottle: 0,
      manualSteer: 0,
      manualTimer: 0,
      walkDir: new THREE.Vector2(0, 0),
      walkSprint: false,
      walkTimer: 0,
      knockVel: new THREE.Vector3(),
      attackCooldown: 0,
    };

    if (vehicle) {
      vehicle.group.rotation.y = rival.rotationY;
    } else {
      avatar.group.rotation.y = rival.rotationY;
    }

    this.rivals.set(id, rival);
    return this.toSnapshot(rival);
  }

  public releaseRival(rivalId?: string): boolean {
    const id = rivalId || this.rivals.keys().next().value;
    if (!id) return false;
    const r = this.rivals.get(id);
    if (!r) return false;
    this.scene.remove(r.group);
    this.rivals.delete(id);
    if (this.spectatedRivalId === id) this.spectatedRivalId = null;
    if (this.activeRace?.rivalId === id) this.clearRace();
    return true;
  }

  public getPrimaryRival(rivalId?: string): RivalEntity | null {
    if (rivalId && this.rivals.has(rivalId)) return this.rivals.get(rivalId)!;
    const first = this.rivals.values().next();
    return first.done ? null : first.value;
  }

  public setSpectateTarget(target: 'player' | 'rival', rivalId?: string): { spectating: string | null; ok: boolean } {
    if (target === 'player') {
      this.spectatedRivalId = null;
      return { spectating: null, ok: true };
    }
    const r = this.getPrimaryRival(rivalId);
    if (!r) return { spectating: null, ok: false };
    this.spectatedRivalId = r.id;
    return { spectating: r.id, ok: true };
  }

  public getSpectatedCameraTarget(): { position: THREE.Vector3; yaw: number; isCar: boolean; name: string } | null {
    if (!this.spectatedRivalId) return null;
    const r = this.rivals.get(this.spectatedRivalId);
    if (!r) {
      this.spectatedRivalId = null;
      return null;
    }
    return {
      position: r.position,
      yaw: r.rotationY,
      isCar: r.mode === 'car',
      name: r.name,
    };
  }

  public driveRival(opts: {
    rivalId?: string;
    throttle?: number;
    steer?: number;
    durationMs?: number;
    targetPos?: { x: number; z: number } | THREE.Vector3;
    targetLabel?: string;
    autodriveToTarget?: boolean;
  }): { ok: boolean; message: string } {
    const r = this.getPrimaryRival(opts.rivalId);
    if (!r) return { ok: false, message: 'No active AI rival — call possess_rival first' };
    if (r.mode !== 'car' || !r.vehicle) {
      return { ok: false, message: `Rival ${r.name} is on foot; possess in mode='car' to drive` };
    }

    if (opts.targetPos) {
      r.targetPos = new THREE.Vector3(opts.targetPos.x, 0, opts.targetPos.z);
      r.targetLabel = opts.targetLabel || 'Waypoint';
      r.autoGoal = opts.autodriveToTarget !== false;
      r.activeLane = null;
      return { ok: true, message: `${r.name} racing via road network toward ${r.targetLabel}` };
    }

    r.autoGoal = false;
    r.manualThrottle = THREE.MathUtils.clamp(Number(opts.throttle) || 0, -1, 1);
    r.manualSteer = THREE.MathUtils.clamp(Number(opts.steer) || 0, -1, 1);
    r.manualTimer = Math.min(4.0, Math.max(0.15, (Number(opts.durationMs) || 900) / 1000));
    return { ok: true, message: `${r.name} driving throttle=${r.manualThrottle} steer=${r.manualSteer}` };
  }

  public startRace(opts: {
    rivalId?: string;
    stationId: GameId;
    stationTitle: string;
    finishPos: THREE.Vector3;
    playerPos: THREE.Vector3;
    playerYaw: number;
  }): RaceSnapshot {
    let r = this.getPrimaryRival(opts.rivalId);
    if (!r || r.mode !== 'car') {
      this.possessRival({
        rivalId: opts.rivalId || 'nova-ai',
        name: r?.name || 'Nova-AI',
        mode: 'car',
        playerPos: opts.playerPos,
        playerYaw: opts.playerYaw,
      });
      r = this.getPrimaryRival(opts.rivalId)!;
    }

    this.clearRace();

    // Place glowing finish beacon at destination station
    const beaconGroup = new THREE.Group();
    beaconGroup.position.set(opts.finishPos.x, 0, opts.finishPos.z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 4.0, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    beam.position.y = 13;
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 6.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.08;
    beaconGroup.add(beam, baseRing);
    this.scene.add(beaconGroup);

    this.activeRace = {
      rivalId: r.id,
      stationId: opts.stationId,
      stationTitle: opts.stationTitle,
      finishPos: opts.finishPos.clone(),
      winner: null,
      beaconGroup,
    };

    r.targetPos = opts.finishPos.clone();
    r.targetLabel = opts.stationTitle;
    r.autoGoal = true;
    r.activeLane = null;

    return this.getRaceSnapshot(opts.playerPos)!;
  }

  public clearRace() {
    if (this.activeRace) {
      this.scene.remove(this.activeRace.beaconGroup);
      this.activeRace = null;
    }
  }

  public commandRivalOnFoot(opts: {
    rivalId?: string;
    move: 'walk' | 'sprint' | 'punch' | 'kick' | 'taunt' | 'follow_player' | 'stop';
    x?: number;
    z?: number;
    durationMs?: number;
    playerPos: THREE.Vector3;
    onHitPlayer?: (damage: number, knockDir: THREE.Vector3, kind: 'punch' | 'kick') => void;
  }): { ok: boolean; message: string; hitLanded?: boolean } {
    const r = this.getPrimaryRival(opts.rivalId);
    if (!r) return { ok: false, message: 'No active AI rival — call possess_rival first' };

    const dx = opts.playerPos.x - r.position.x;
    const dz = opts.playerPos.z - r.position.z;
    const dist = Math.hypot(dx, dz);

    if (opts.move === 'follow_player') {
      r.followPlayer = true;
      r.actionText = 'Following Player';
      return { ok: true, message: `${r.name} following player` };
    }
    if (opts.move === 'stop') {
      r.followPlayer = false;
      r.walkTimer = 0;
      r.autoGoal = false;
      return { ok: true, message: `${r.name} stopped` };
    }
    if (opts.move === 'walk' || opts.move === 'sprint') {
      r.followPlayer = false;
      const vx = typeof opts.x === 'number' ? opts.x : dist > 0.2 ? dx / dist : 0;
      const vz = typeof opts.z === 'number' ? opts.z : dist > 0.2 ? dz / dist : 1;
      const len = Math.hypot(vx, vz) || 1;
      r.walkDir.set(vx / len, vz / len);
      r.walkSprint = opts.move === 'sprint';
      r.walkTimer = Math.min(3.5, Math.max(0.2, (Number(opts.durationMs) || 800) / 1000));
      return { ok: true, message: `${r.name} ${opts.move}ing` };
    }

    if (opts.move === 'taunt') {
      r.avatar.play('victory', 1.1);
      r.actionText = 'Taunting!';
      soundEngine.playHover();
      return { ok: true, message: `${r.name} taunted player` };
    }

    if (opts.move === 'punch' || opts.move === 'kick') {
      if (r.attackCooldown > 0) {
        return { ok: true, message: `${r.name} recovering attack stance`, hitLanded: false };
      }
      if (dist > 0.1) {
        r.rotationY = Math.atan2(dx, dz);
        r.avatar.group.rotation.y = r.rotationY;
      }
      const clip = opts.move === 'kick' ? 'kick' : Math.random() < 0.5 ? 'jab' : 'cross';
      r.avatar.play(clip, 1.15);
      if (clip === 'kick') soundEngine.playTehelkaKick();
      else soundEngine.playPunchWhoosh();
      r.attackCooldown = 0.55;
      r.actionText = clip === 'kick' ? 'Dropkick!' : 'Jab!';

      const reach = opts.move === 'kick' ? 3.2 : 2.6;
      if (dist <= reach) {
        const knockDir = new THREE.Vector3(dx / Math.max(0.1, dist), 0, dz / Math.max(0.1, dist));
        const dmg = opts.move === 'kick' ? 14 : 8;
        opts.onHitPlayer?.(dmg, knockDir, opts.move);
        return { ok: true, message: `${r.name} landed ${opts.move} on player!`, hitLanded: true };
      }
      return { ok: true, message: `${r.name} swung ${opts.move} (dist ${dist.toFixed(1)}m)`, hitLanded: false };
    }

    return { ok: false, message: `Unknown rival move: ${opts.move}` };
  }

  /** Called when the human player spars/strikes nearest nearby AI rival on foot */
  public playerStrikeNearestRival(playerPos: THREE.Vector3, playerYaw: number): { hit: boolean; rivalName?: string; ko?: boolean } {
    let best: RivalEntity | null = null;
    let bestDist = 3.6;
    for (const r of this.rivals.values()) {
      if (r.mode === 'car' || r.health <= 0) continue;
      const d = r.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
    }
    if (!best) return { hit: false };

    best.health = Math.max(0, best.health - 18);
    best.energy = Math.min(100, best.energy + 15);
    const away = new THREE.Vector3().subVectors(best.position, playerPos).setY(0);
    if (away.lengthSq() < 0.01) {
      away.set(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
    }
    away.normalize();
    best.knockVel.addScaledVector(away, 8.5);
    if (best.health <= 0) {
      best.avatar.play('ko', 1);
      best.actionText = 'K.O.!';
      soundEngine.playRingBell();
      setTimeout(() => {
        if (this.rivals.has(best!.id)) {
          best!.health = 100;
          best!.avatar.play('idle', 1);
          best!.actionText = 'Rematch Ready';
        }
      }, 3500);
      return { hit: true, rivalName: best.name, ko: true };
    } else {
      best.avatar.play('hit_heavy', 1);
      soundEngine.playKickHit();
      return { hit: true, rivalName: best.name, ko: false };
    }
  }

  public hasNearbySparRival(playerPos: THREE.Vector3): RivalSnapshot | null {
    for (const r of this.rivals.values()) {
      if (r.mode !== 'car' && r.position.distanceTo(playerPos) < 5.5) {
        return this.toSnapshot(r);
      }
    }
    return null;
  }

  private computeRivalCarControls(r: RivalEntity, lanes: WorldRoadLane[]): { throttle: number; steer: number } {
    if (!r.targetPos) return { throttle: 0, steer: 0 };
    const distToGoal = r.position.distanceTo(r.targetPos);
    if (distToGoal < 10) {
      r.autoGoal = false;
      r.targetPos = null;
      return { throttle: 0, steer: 0 };
    }

    const forward = new THREE.Vector3(Math.sin(r.rotationY), 0, Math.cos(r.rotationY));
    const goalDir = r.targetPos.clone().sub(r.position).setY(0);
    const useDirect = distToGoal < 30 || lanes.length === 0;

    let targetPoint = r.targetPos;
    if (!useDirect) {
      const evalLane = (l: WorldRoadLane) => {
        const toCar = r.position.clone().sub(l.worldStart);
        const proj = Math.max(0, Math.min(l.length, toCar.dot(l.direction)));
        const pt = l.worldStart.clone().addScaledVector(l.direction, proj);
        return {
          proj,
          lateral: r.position.distanceTo(pt),
          align: forward.dot(l.direction),
          goalDist: l.worldEnd.distanceTo(r.targetPos!),
        };
      };

      if (r.activeLane) {
        const ev = evalLane(r.activeLane);
        if (ev.proj >= r.activeLane.length - 4 || ev.lateral > 18) {
          const cands = lanes.filter((c) => c.id !== r.activeLane!.id && c.worldStart.distanceTo(r.activeLane!.worldEnd) < 6);
          if (cands.length > 0) {
            cands.sort((a, b) => a.worldEnd.distanceTo(r.targetPos!) - b.worldEnd.distanceTo(r.targetPos!));
            r.activeLane = cands[0];
          } else {
            r.activeLane = null;
          }
        }
      }

      if (!r.activeLane) {
        let best: WorldRoadLane | null = null;
        let bestScore = Infinity;
        for (const cand of lanes) {
          const ev = evalLane(cand);
          const score = ev.lateral * 1.4 + ev.goalDist * 0.65 - ev.align * 4.5;
          if (score < bestScore) {
            bestScore = score;
            best = cand;
          }
        }
        r.activeLane = best;
      }

      if (r.activeLane) {
        const ev = evalLane(r.activeLane);
        const look = Math.min(r.activeLane.length, ev.proj + 12);
        targetPoint = r.activeLane.worldStart.clone().addScaledVector(r.activeLane.direction, look);
      }
    }

    const dx = targetPoint.x - r.position.x;
    const dz = targetPoint.z - r.position.z;
    const cosR = Math.cos(r.rotationY);
    const sinR = Math.sin(r.rotationY);
    const localX = dx * cosR - dz * sinR;
    const localZ = dx * sinR + dz * cosR;
    const ldSq = Math.max(1.0, localX * localX + localZ * localZ);
    const steer =
      localZ < 0
        ? localX >= 0
          ? -0.9
          : 0.9
        : THREE.MathUtils.clamp(-(2.0 * localX) / ldSq * 4.2, -0.9, 0.9);

    const throttle = distToGoal < 18 ? 0.45 : Math.abs(steer) > 0.35 ? 0.65 : 1.0;
    void goalDir;
    return { throttle, steer };
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    lanes: WorldRoadLane[]
  ) {
    for (const r of this.rivals.values()) {
      r.nameplate.lookAt(cameraPos);
      this.refreshNameplate(r);
      if (r.attackCooldown > 0) r.attackCooldown = Math.max(0, r.attackCooldown - delta);

      if (r.mode === 'car' && r.vehicle) {
        let throttle = 0;
        let steer = 0;
        if (r.manualTimer > 0) {
          r.manualTimer = Math.max(0, r.manualTimer - delta);
          throttle = r.manualThrottle;
          steer = r.manualSteer;
        } else if (r.autoGoal && r.targetPos) {
          const ctrl = this.computeRivalCarControls(r, lanes);
          throttle = ctrl.throttle;
          steer = ctrl.steer;
        }

        const maxSpd = r.spec?.maxSpeed ?? 42;
        if (throttle > 0) {
          r.speed = Math.min(maxSpd * 0.88, r.speed + throttle * 18 * delta);
        } else if (throttle < 0) {
          r.speed = Math.max(-14, r.speed + throttle * 24 * delta);
        } else {
          r.speed *= Math.exp(-2.2 * delta);
          if (Math.abs(r.speed) < 0.08) r.speed = 0;
        }

        if (Math.abs(r.speed) > 0.25 && Math.abs(steer) > 0.02) {
          const sign = r.speed >= 0 ? 1 : -1;
          r.rotationY -= steer * sign * 2.1 * delta * Math.min(1, Math.abs(r.speed) / 8);
        }

        r.position.x += Math.sin(r.rotationY) * r.speed * delta;
        r.position.z += Math.cos(r.rotationY) * r.speed * delta;

        r.group.position.copy(r.position);
        r.vehicle.group.rotation.y = r.rotationY;
        r.vehicle.speed = r.speed;
        r.vehicle.updateWheelVisuals(delta, r.speed, -steer * 0.45);
        r.vehicle.setBrakingState(throttle < 0);
        r.nameplate.position.set(0, 2.7, 0);
      } else {
        // On-foot / Fighter Rival
        let isMoving = false;
        let isSprinting = false;

        if (r.knockVel.lengthSq() > 0.05) {
          r.position.addScaledVector(r.knockVel, delta);
          r.knockVel.multiplyScalar(Math.exp(-7 * delta));
        }

        if (r.health > 0) {
          if (r.walkTimer > 0) {
            r.walkTimer = Math.max(0, r.walkTimer - delta);
            const spd = r.walkSprint ? 8.2 : 4.4;
            r.position.x += r.walkDir.x * spd * delta;
            r.position.z += r.walkDir.y * spd * delta;
            r.rotationY = Math.atan2(r.walkDir.x, r.walkDir.y);
            isMoving = true;
            isSprinting = r.walkSprint;
          } else if (r.followPlayer) {
            const dx = playerPos.x - r.position.x;
            const dz = playerPos.z - r.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 2.6) {
              const spd = dist > 9 ? 7.8 : 4.4;
              r.position.x += (dx / dist) * spd * delta;
              r.position.z += (dz / dist) * spd * delta;
              r.rotationY = Math.atan2(dx, dz);
              isMoving = true;
              isSprinting = dist > 9;
            }
          }
        }

        r.group.position.copy(r.position);
        r.avatar.group.rotation.y = r.rotationY;
        r.avatar.update(delta, isMoving, isSprinting, false);
        r.nameplate.position.set(0, 2.25, 0);
      }
    }

    // Check active street race win condition
    if (this.activeRace && !this.activeRace.winner) {
      const finish = this.activeRace.finishPos;
      const pDist = playerPos.distanceTo(finish);
      const r = this.rivals.get(this.activeRace.rivalId);
      const rDist = r ? r.position.distanceTo(finish) : Infinity;

      if (pDist < 16) {
        this.activeRace.winner = 'player';
        soundEngine.playWin();
      } else if (rDist < 16) {
        this.activeRace.winner = 'rival';
        soundEngine.playRingBell();
      }
    }
  }

  public toSnapshot(r: RivalEntity): RivalSnapshot {
    return {
      id: r.id,
      name: r.name,
      mode: r.mode,
      x: +r.position.x.toFixed(2),
      z: +r.position.z.toFixed(2),
      yaw: +r.rotationY.toFixed(3),
      speedKmh: Math.round(Math.abs(r.speed) * 3.6),
      health: Math.round(r.health),
      energy: Math.round(r.energy),
      targetLabel: r.targetLabel,
      vehicleName: r.spec?.name || null,
    };
  }

  public getAllSnapshots(): RivalSnapshot[] {
    return Array.from(this.rivals.values()).map((r) => this.toSnapshot(r));
  }

  public getRaceSnapshot(playerPos: THREE.Vector3): RaceSnapshot | null {
    if (!this.activeRace) return null;
    const r = this.rivals.get(this.activeRace.rivalId);
    const pDist = Math.round(playerPos.distanceTo(this.activeRace.finishPos));
    const rDist = r ? Math.round(r.position.distanceTo(this.activeRace.finishPos)) : 9999;
    return {
      rivalId: this.activeRace.rivalId,
      rivalName: r?.name || 'AI Rival',
      stationId: this.activeRace.stationId,
      stationTitle: this.activeRace.stationTitle,
      finishX: this.activeRace.finishPos.x,
      finishZ: this.activeRace.finishPos.z,
      playerDistM: pDist,
      rivalDistM: rDist,
      leader: Math.abs(pDist - rDist) <= 2 ? 'tied' : pDist < rDist ? 'player' : 'rival',
      winner: this.activeRace.winner,
    };
  }

  public dispose() {
    this.clearRace();
    for (const r of this.rivals.values()) {
      this.scene.remove(r.group);
    }
    this.rivals.clear();
    this.spectatedRivalId = null;
  }
}
