import * as THREE from 'three';
import { ChunkManager } from '../ChunkManager';
import { TrafficVehicle, WorldRoadLane } from './TrafficVehicle';
import { getRingLanes } from '../RingRoad';

export class TrafficManager {
  private scene: THREE.Scene;
  private chunkManager: ChunkManager;
  public vehicles: TrafficVehicle[] = [];
  public maxVehicles = 8;
  private spawnCooldown = 1.0;
  private modelCounter = 0;

  constructor(scene: THREE.Scene, chunkManager: ChunkManager) {
    this.scene = scene;
    this.chunkManager = chunkManager;
  }

  /**
   * Translates chunk-relative road lanes into global world coordinates
   */
  private laneCache: WorldRoadLane[] = [];
  private laneCacheVersion = -1;

  /** World-space lanes of all active chunks; rebuilt only when the chunk set changes (was every frame, twice). */
  public extractWorldLanes(): WorldRoadLane[] {
    if (this.laneCacheVersion === this.chunkManager.version) return this.laneCache;
    const worldLanes: WorldRoadLane[] = [];

    for (const chunk of this.chunkManager.activeChunks.values()) {
      const cx = chunk.centerX;
      const cz = chunk.centerZ;

      for (const lane of chunk.lanes) {
        const worldStart = new THREE.Vector3(cx + lane.start.x, 0.02, cz + lane.start.z);
        const worldEnd = new THREE.Vector3(cx + lane.end.x, 0.02, cz + lane.end.z);
        const length = worldStart.distanceTo(worldEnd);

        worldLanes.push({
          id: lane.id,
          worldStart,
          worldEnd,
          direction: lane.direction.clone(),
          speedLimit: lane.speedLimit,
          length,
        });
      }
    }

    this.laneCache = [...worldLanes, ...getRingLanes()];
    this.laneCacheVersion = this.chunkManager.version;
    return this.laneCache;
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    isDriving: boolean
  ) {
    const allWorldLanes = this.extractWorldLanes();
    if (allWorldLanes.length === 0) return;

    // 1. Despawn vehicles that wandered too far from player (>130m) or flagged despawned
    for (const v of this.vehicles) {
      if (v.group.position.distanceTo(playerPos) > 130) {
        v.dispose();
      }
    }
    this.vehicles = this.vehicles.filter((v) => !v.isDespawned);

    // 2. Spawn incoming or outgoing traffic up to maxVehicles
    this.spawnCooldown -= delta;
    if (this.vehicles.length < this.maxVehicles && this.spawnCooldown <= 0) {
      this.spawnCooldown = 1.2; // rate limiter to prevent burst spawns

      // Find candidate lanes within comfortable streaming distance (30m to 90m from player)
      const candidateLanes = allWorldLanes.filter((lane) => {
        const d = lane.worldStart.distanceTo(playerPos);
        return d >= 30 && d <= 90;
      });

      if (candidateLanes.length > 0) {
        // Pick a random lane
        const selectedLane = candidateLanes[Math.floor(Math.random() * candidateLanes.length)];

        // Ensure no other traffic car is too close to spawn start
        const isOccupied = this.vehicles.some(
          (v) => v.group.position.distanceTo(selectedLane.worldStart) < 18
        );

        if (!isOccupied) {
          const newCar = new TrafficVehicle(
            this.scene,
            selectedLane,
            Math.random() * 10,
            this.modelCounter++
          );
          this.vehicles.push(newCar);
        }
      }
    }

    // 3. Step all active traffic vehicles
    for (const vehicle of this.vehicles) {
      vehicle.update(delta, this.vehicles, playerPos, isDriving, allWorldLanes);
    }
  }

  public dispose() {
    for (const v of this.vehicles) {
      v.dispose();
    }
    this.vehicles = [];
  }
}
