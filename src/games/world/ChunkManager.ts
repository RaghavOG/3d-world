import * as THREE from 'three';

export interface RoadChunk {
  group: THREE.Group;
  chunkIndex: number;
  zCenter: number;
}

export class ChunkManager {
  private scene: THREE.Scene;
  public activeChunks: Map<number, RoadChunk> = new Map();
  public chunkLength = 50.0;
  public visibleChunksAhead = 3;
  public visibleChunksBehind = 2;

  // Shared Materials (reused across all chunks to minimize draw calls)
  private roadMaterial: THREE.MeshStandardMaterial;
  private sidewalkMaterial: THREE.MeshStandardMaterial;
  private stripeYellowMat: THREE.MeshBasicMaterial;
  private stripeWhiteMat: THREE.MeshBasicMaterial;
  private buildingMaterial: THREE.MeshStandardMaterial;
  private windowMaterial: THREE.MeshBasicMaterial;
  private trunkMaterial: THREE.MeshStandardMaterial;
  private leavesMaterial: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.roadMaterial = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.8,
      metalness: 0.1,
    });

    this.sidewalkMaterial = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7,
      metalness: 0.2,
    });

    this.stripeYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.stripeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.buildingMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.6,
    });

    this.windowMaterial = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    this.trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    this.leavesMaterial = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
  }

  public updatePlayerPosition(playerZ: number) {
    const currentChunkIndex = Math.floor(playerZ / this.chunkLength);

    const minIndex = currentChunkIndex - this.visibleChunksBehind;
    const maxIndex = currentChunkIndex + this.visibleChunksAhead;

    // 1. Despawn chunks out of range
    for (const [index, chunk] of this.activeChunks.entries()) {
      if (index < minIndex || index > maxIndex) {
        this.scene.remove(chunk.group);
        this.activeChunks.delete(index);
      }
    }

    // 2. Spawn new chunks in range
    for (let index = minIndex; index <= maxIndex; index++) {
      if (!this.activeChunks.has(index)) {
        const chunk = this.createChunk(index);
        this.scene.add(chunk.group);
        this.activeChunks.set(index, chunk);
      }
    }
  }

  private createChunk(index: number): RoadChunk {
    const group = new THREE.Group();
    const zCenter = (index + 0.5) * this.chunkLength;
    group.position.set(0, 0, zCenter);

    // 1. Asphalt Road Segment (16m wide x 50m long)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(16, this.chunkLength),
      this.roadMaterial
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    group.add(road);

    // Double Yellow Center Lines
    const createStripe = (x: number) => {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, this.chunkLength),
        this.stripeYellowMat
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.03, 0);
      group.add(stripe);
    };
    createStripe(-0.15);
    createStripe(0.15);

    // White dashed outer lane markings
    for (let lz = -this.chunkLength / 2 + 3; lz < this.chunkLength / 2; lz += 6) {
      const dash1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3), this.stripeWhiteMat);
      dash1.rotation.x = -Math.PI / 2;
      dash1.position.set(-3.6, 0.03, lz);

      const dash2 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3), this.stripeWhiteMat);
      dash2.rotation.x = -Math.PI / 2;
      dash2.position.set(3.6, 0.03, lz);

      group.add(dash1, dash2);
    }

    // 2. Concrete Sidewalks with Curbs (left and right)
    const leftSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.25, this.chunkLength),
      this.sidewalkMaterial
    );
    leftSidewalk.position.set(-11, 0.12, 0);
    leftSidewalk.receiveShadow = true;

    const rightSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.25, this.chunkLength),
      this.sidewalkMaterial
    );
    rightSidewalk.position.set(11, 0.12, 0);
    rightSidewalk.receiveShadow = true;

    group.add(leftSidewalk, rightSidewalk);

    // 3. Trees on Sidewalks (Elevated canopy y >= 2.5 so player passes underneath freely)
    this.addTree(group, -12.5, -15);
    this.addTree(group, 12.5, -15);
    this.addTree(group, -12.5, 15);
    this.addTree(group, 12.5, 15);

    // 4. Streetlamps with night sensors
    this.addStreetlamp(group, -8.6, -10, 0);
    this.addStreetlamp(group, 8.6, 10, Math.PI);

    // 5. Commercial Buildings along Avenue
    this.addBuilding(group, -20, 0, 10, 18, 22);
    this.addBuilding(group, 20, 0, 10, 18, 22);

    return { group, chunkIndex: index, zCenter };
  }

  private addTree(group: THREE.Group, x: number, z: number) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    // Slim trunk
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.7, 0.5), this.trunkMaterial);
    trunk.position.y = 1.35;
    trunk.castShadow = true;
    tree.add(trunk);

    // Leaves canopy starting above head height (y = 2.5)
    const leaves1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 2.8), this.leavesMaterial);
    leaves1.position.y = 3.2;
    leaves1.castShadow = true;

    const leaves2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.8), this.leavesMaterial);
    leaves2.position.y = 4.3;
    leaves2.castShadow = true;

    tree.add(leaves1, leaves2);
    group.add(tree);
  }

  private addStreetlamp(group: THREE.Group, x: number, z: number, rotY: number) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    lamp.rotation.y = rotY;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 4.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    pole.position.y = 2.3;
    pole.castShadow = true;

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    arm.position.set(0, 4.6, 0.5);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    bulb.position.set(0, 4.5, 1.0);

    const light = new THREE.PointLight(0x00f0ff, 0.5, 14);
    light.position.set(0, 4.5, 1.0);

    lamp.add(pole, arm, bulb, light);
    group.add(lamp);
  }

  private addBuilding(group: THREE.Group, x: number, z: number, w: number, h: number, d: number) {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.buildingMaterial);
    bldg.position.set(x, h / 2, z);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    group.add(bldg);

    // Glowing window strips
    for (let y = 3.5; y < h - 2; y += 3) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.1, 0.5, d + 0.1),
        this.windowMaterial
      );
      win.position.set(x, y, z);
      group.add(win);
    }
  }
}
