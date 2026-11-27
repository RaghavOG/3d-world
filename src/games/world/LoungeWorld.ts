import * as THREE from 'three';
import { GameId } from '@/lib/types';
import { soundEngine } from '@/lib/soundEngine';
import { VoxelAvatar } from './VoxelAvatar';
import { VoxelVehicle } from './VoxelVehicle';

export interface StationData {
  id: GameId;
  title: string;
  category: string;
  status: 'Playable' | 'In Development' | 'Planned';
  icon: string;
  position: THREE.Vector3;
  color: number;
}

export class LoungeWorld {
  private container: HTMLElement | null = null;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer | null = null;
  private animFrameId: number | null = null;
  private clock: THREE.Clock;

  // Player & Avatar
  public avatar!: VoxelAvatar;
  public playerPosition = new THREE.Vector3(0, 0, 12);
  public yaw = 0;
  public pitch = 0.22;
  public speed = 8.0;
  public isSprinting = false;
  public isJumping = false;
  public verticalVelocity = 0;

  // Driveable Vehicle System
  public playerCar!: VoxelVehicle;
  public isDriving = false;
  public nearbyCar = false;
  private cameraDistance = 5.2;
  private cameraHeight = 2.6;

  // Input states
  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    handbrake: false,
  };
  public virtualJoystick = { x: 0, y: 0 };

  // Stations & Proximity
  public stations: StationData[] = [];
  public stationObjects: THREE.Group[] = [];
  public currentNearbyStation: StationData | null = null;
  public onProximityChange?: (station: StationData | null) => void;
  public onDrivingChange?: (isDriving: boolean) => void;

  // Pointer dragging
  private isPointerDown = false;
  private prevPointerX = 0;
  private prevPointerY = 0;

  // Zero-allocation reusable vectors
  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _moveDir = new THREE.Vector3();
  private _camTarget = new THREE.Vector3();

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 300);
    this.clock = new THREE.Clock();
    this.initStationDefinitions();
  }

  private initStationDefinitions() {
    this.stations = [
      {
        id: 'wwe-fighters',
        title: 'WWE WrestleColosseum',
        category: 'Combat Arena',
        status: 'Playable',
        icon: '🥊⚡',
        position: new THREE.Vector3(0, 0, -22),
        color: 0xf43f5e,
      },
      {
        id: 'tictactoe-3d',
        title: '3D Cyber Arcade',
        category: 'Tabletop Arcade',
        status: 'Playable',
        icon: '❌⭕',
        position: new THREE.Vector3(-18, 0, -6),
        color: 0x00f0ff,
      },
      {
        id: 'connect4-3d',
        title: '3D Connect 4',
        category: 'Tabletop',
        status: 'In Development',
        icon: '🔴🟡',
        position: new THREE.Vector3(-18, 0, 8),
        color: 0xf43f5e,
      },
      {
        id: 'chess-3d',
        title: 'Grand Chess Pavilion',
        category: 'Tabletop',
        status: 'Planned',
        icon: '♟️',
        position: new THREE.Vector3(-18, 0, 22),
        color: 0xf59e0b,
      },
      {
        id: 'tower-stacker',
        title: '3D Tower Stacker',
        category: 'Arcade',
        status: 'In Development',
        icon: '🧱',
        position: new THREE.Vector3(18, 0, -6),
        color: 0x10b981,
      },
      {
        id: 'air-hockey',
        title: 'Air Hockey Lounge',
        category: 'Sports',
        status: 'In Development',
        icon: '🏒',
        position: new THREE.Vector3(18, 0, 8),
        color: 0x38bdf8,
      },
      {
        id: 'bowling',
        title: 'Ten-Pin Bowling Palace',
        category: 'Sports',
        status: 'Planned',
        icon: '🎳',
        position: new THREE.Vector3(18, 0, 22),
        color: 0xa855f7,
      },
      {
        id: 'pool-8ball',
        title: '8-Ball Billiards Club',
        category: 'Sports',
        status: 'Planned',
        icon: '🎱',
        position: new THREE.Vector3(0, 0, 30),
        color: 0x059669,
      },
    ];
  }

  public init(container: HTMLElement) {
    this.container = container;
    const width = container.clientWidth;
    const height = container.clientHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.setupLighting();
    this.buildCityInfrastructure();
    this.spawnEntities();
    this.buildGameBuildings();
    this.setupEventListeners();

    this.animate();
  }

  private setupLighting() {
    const ambient = new THREE.AmbientLight(0x1e293b, 1.4);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(40, 60, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    this.scene.add(sun);
  }

  private spawnEntities() {
    // 1. Minecraft User Avatar
    this.avatar = new VoxelAvatar({
      skinColor: 0xffdbac,
      shirtColor: 0x00f0ff,
      pantsColor: 0x1e293b,
      hairColor: 0x3e2723,
    });
    this.avatar.group.position.copy(this.playerPosition);
    this.scene.add(this.avatar.group);

    // 2. Driveable Voxel Sports Car parked on the main road
    this.playerCar = new VoxelVehicle(0x00f0ff);
    this.playerCar.group.position.set(3.2, 0, 10);
    this.playerCar.group.rotation.y = 0;
    this.scene.add(this.playerCar.group);

    // 3. Ambient NPC traffic cars
    const npcColors = [0xf43f5e, 0xf59e0b, 0x10b981, 0x8b5cf6];
    const npcZPositions = [-25, -10, 5, 20];
    npcColors.forEach((color, i) => {
      const npcCar = new VoxelVehicle(color);
      npcCar.group.position.set(-3.2, 0, npcZPositions[i]);
      npcCar.group.rotation.y = Math.PI; // Driving opposite lane
      this.scene.add(npcCar.group);
    });
  }

  private buildCityInfrastructure() {
    // 1. Asphalt Main Boulevard (North-South Avenue)
    const roadGeo = new THREE.PlaneGeometry(14, 140);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, 0);
    road.receiveShadow = true;
    this.scene.add(road);

    // Yellow Double Center Lines
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const createStripe = (x: number) => {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 138), yellowMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.03, 0);
      this.scene.add(stripe);
    };
    createStripe(-0.15);
    createStripe(0.15);

    // White dashed outer lane lines
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let z = -65; z < 65; z += 6) {
      const dash1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3), whiteMat);
      dash1.rotation.x = -Math.PI / 2;
      dash1.position.set(-3.5, 0.03, z);

      const dash2 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3), whiteMat);
      dash2.rotation.x = -Math.PI / 2;
      dash2.position.set(3.5, 0.03, z);

      this.scene.add(dash1, dash2);
    }

    // 2. Sidewalks on both sides
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const createSidewalk = (x: number) => {
      const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(6, 0.25, 140), sidewalkMat);
      sidewalk.position.set(x, 0.12, 0);
      sidewalk.receiveShadow = true;
      this.scene.add(sidewalk);
    };
    createSidewalk(-10);
    createSidewalk(10);

    // 3. Voxel Trees alongside sidewalks
    for (let z = -60; z <= 60; z += 12) {
      this.createVoxelTree(-12.5, z);
      this.createVoxelTree(12.5, z);
    }

    // 4. Modern Streetlights
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8 });
    for (let z = -55; z <= 55; z += 18) {
      this.createStreetlamp(-7.4, z, 0);
      this.createStreetlamp(7.4, z, Math.PI);
    }
  }

  private createVoxelTree(x: number, z: number) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    // Wood Trunk (0.5 x 2.4 x 0.5)
    const trunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 2.4, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    tree.add(trunk);

    // Voxel Leaves Layers (Green cubes)
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    const leaves1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 2.4), leafMat);
    leaves1.position.y = 2.8;
    leaves1.castShadow = true;

    const leaves2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.6), leafMat);
    leaves2.position.y = 3.7;
    leaves2.castShadow = true;

    tree.add(leaves1, leaves2);
    this.scene.add(tree);
  }

  private createStreetlamp(x: number, z: number, rotY: number) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    lamp.rotation.y = rotY;

    // Pole
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 4.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    pole.position.y = 2.25;
    pole.castShadow = true;

    // Overhang arm
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    arm.position.set(0, 4.5, 0.5);

    // Light bulb
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    bulb.position.set(0, 4.4, 1.0);

    const point = new THREE.PointLight(0x00f0ff, 1.2, 12);
    point.position.set(0, 4.4, 1.0);

    lamp.add(pole, arm, bulb, point);
    this.scene.add(lamp);
  }

  private buildGameBuildings() {
    this.stationObjects = [];

    this.stations.forEach((st) => {
      const group = new THREE.Group();
      group.position.copy(st.position);

      if (st.id === 'wwe-fighters') {
        // Grand WrestleColosseum Stadium
        const stadium = new THREE.Mesh(
          new THREE.CylinderGeometry(8, 9, 4, 32),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.7 })
        );
        stadium.position.y = 2;
        stadium.castShadow = true;
        group.add(stadium);

        // Entrance Portal
        const portal = new THREE.Mesh(
          new THREE.BoxGeometry(3.5, 3, 2),
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x881337 })
        );
        portal.position.set(0, 1.5, 8);
        group.add(portal);

        // Spotlights
        const spot = new THREE.SpotLight(0xf43f5e, 4, 30, Math.PI / 4);
        spot.position.set(0, 12, 0);
        group.add(spot);
      } else {
        // Arcade Pavilion Building
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(7, 6, 7),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 })
        );
        bldg.position.y = 3;
        bldg.castShadow = true;
        group.add(bldg);

        // Glass Frontage with glow
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(5, 4, 0.2),
          new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.4 })
        );
        glass.position.set(0, 2.5, 3.51);
        group.add(glass);
      }

      // Billboard
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;

      ctx.fillStyle = 'rgba(10, 14, 24, 0.9)';
      ctx.strokeStyle = st.status === 'Playable' ? '#00f0ff' : '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(10, 10, 236, 108, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.title, 128, 55);

      ctx.fillStyle = st.status === 'Playable' ? '#10b981' : '#94a3b8';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(st.status === 'Playable' ? '● PLAY NOW' : 'COMING SOON', 128, 90);

      const billboardTex = new THREE.CanvasTexture(canvas);
      const billboard = new THREE.Mesh(
        new THREE.PlaneGeometry(3.0, 1.5),
        new THREE.MeshBasicMaterial({ map: billboardTex, transparent: true })
      );
      billboard.position.y = 5.5;
      billboard.name = 'billboard';
      group.add(billboard);

      this.scene.add(group);
      this.stationObjects.push(group);
    });
  }

  public toggleDriveMode() {
    if (this.isDriving) {
      // Exit vehicle
      this.isDriving = false;
      soundEngine.stopCarEngine();
      this.avatar.group.visible = true;
      this.playerPosition.copy(this.playerCar.group.position).add(new THREE.Vector3(-2.2, 0, 0));
      this.avatar.group.position.copy(this.playerPosition);
      if (this.onDrivingChange) this.onDrivingChange(false);
    } else {
      // Enter vehicle if near
      const dist = this.playerPosition.distanceTo(this.playerCar.group.position);
      if (dist < 4.5) {
        this.isDriving = true;
        this.avatar.group.visible = false;
        soundEngine.startCarEngine();
        if (this.onDrivingChange) this.onDrivingChange(true);
      }
    }
  }

  private setupEventListeners() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);

    if (this.container) {
      this.container.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyF') {
      this.toggleDriveMode();
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.isSprinting = true;
        break;
      case 'Space':
        if (this.isDriving) {
          this.keys.handbrake = true;
        } else if (!this.isJumping) {
          this.isJumping = true;
          this.verticalVelocity = 8.0;
        }
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.isSprinting = false;
        break;
      case 'Space':
        this.keys.handbrake = false;
        break;
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.isPointerDown = true;
    this.prevPointerX = e.clientX;
    this.prevPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isPointerDown) return;
    const deltaX = e.clientX - this.prevPointerX;
    const deltaY = e.clientY - this.prevPointerY;
    this.prevPointerX = e.clientX;
    this.prevPointerY = e.clientY;

    this.yaw -= deltaX * 0.0035;
    this.pitch -= deltaY * 0.0035;
    this.pitch = Math.max(-0.2, Math.min(Math.PI / 3, this.pitch));
  };

  private onPointerUp = () => {
    this.isPointerDown = false;
  };

  private onResize = () => {
    if (!this.container || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public teleportTo(stationId: GameId) {
    const station = this.stations.find((s) => s.id === stationId);
    if (!station) return;

    soundEngine.playPlace('X');
    if (this.isDriving) {
      this.playerCar.group.position.copy(station.position).add(new THREE.Vector3(0, 0, 8));
      this.playerCar.speed = 0;
    } else {
      this.playerPosition.copy(station.position).add(new THREE.Vector3(0, 0, 8));
      this.avatar.group.position.copy(this.playerPosition);
    }
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();

    if (this.isDriving) {
      this.updateDriving(delta);
    } else {
      this.updateWalking(delta);
    }

    this.checkProximity();

    // Billboards face camera
    this.stationObjects.forEach((stObj) => {
      const bb = stObj.getObjectByName('billboard');
      if (bb) bb.lookAt(this.camera.position);
    });

    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private updateDriving(delta: number) {
    let throttle = 0;
    if (this.keys.forward || this.virtualJoystick.y < -0.2) throttle = 1;
    if (this.keys.backward || this.virtualJoystick.y > 0.2) throttle = -1;

    let steer = 0;
    if (this.keys.left || this.virtualJoystick.x < -0.2) steer = -1;
    if (this.keys.right || this.virtualJoystick.x > 0.2) steer = 1;

    this.playerCar.update(delta, throttle, steer, this.keys.handbrake);
    soundEngine.updateCarEngine(Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed);

    // Follow camera behind car
    const carPos = this.playerCar.group.position;
    const carRot = this.playerCar.group.rotation.y;

    const followDist = 8.5 + (Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed) * 3.0;
    const camOffset = new THREE.Vector3(
      -Math.sin(carRot) * followDist,
      3.8,
      -Math.cos(carRot) * followDist
    );

    this.camera.position.copy(carPos).add(camOffset);
    this._camTarget.copy(carPos).add(new THREE.Vector3(0, 1.2, 0));
    this.camera.lookAt(this._camTarget);
  }

  private updateWalking(delta: number) {
    const currentSpeed = (this.isSprinting ? this.speed * 1.6 : this.speed) * delta;

    this._forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    this._right.set(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);

    this._moveDir.set(0, 0, 0);

    if (this.keys.forward) this._moveDir.add(this._forward);
    if (this.keys.backward) this._moveDir.sub(this._forward);
    if (this.keys.right) this._moveDir.add(this._right);
    if (this.keys.left) this._moveDir.sub(this._right);

    if (Math.abs(this.virtualJoystick.y) > 0.1) {
      this._moveDir.addScaledVector(this._forward, -this.virtualJoystick.y);
    }
    if (Math.abs(this.virtualJoystick.x) > 0.1) {
      this._moveDir.addScaledVector(this._right, this.virtualJoystick.x);
    }

    const isMoving = this._moveDir.lengthSq() > 0.001;

    if (isMoving) {
      this._moveDir.normalize();
      this.playerPosition.addScaledVector(this._moveDir, currentSpeed);

      const targetAngle = Math.atan2(this._moveDir.x, this._moveDir.z);
      this.avatar.group.rotation.y = THREE.MathUtils.lerp(
        this.avatar.group.rotation.y,
        targetAngle,
        delta * 12
      );
    }

    if (this.isJumping) {
      this.playerPosition.y += this.verticalVelocity * delta;
      this.verticalVelocity -= 22 * delta;
      if (this.playerPosition.y <= 0) {
        this.playerPosition.y = 0;
        this.isJumping = false;
        this.verticalVelocity = 0;
      }
    }

    this.avatar.group.position.copy(this.playerPosition);
    this.avatar.update(delta, isMoving, this.isSprinting, this.isJumping);

    // Follow camera
    const camOffset = new THREE.Vector3(
      Math.sin(this.yaw) * this.cameraDistance * Math.cos(this.pitch),
      this.cameraHeight + Math.sin(this.pitch) * this.cameraDistance,
      Math.cos(this.yaw) * this.cameraDistance * Math.cos(this.pitch)
    );

    this.camera.position.copy(this.playerPosition).add(camOffset);
    this._camTarget.copy(this.playerPosition).add(new THREE.Vector3(0, 1.4, 0));
    this.camera.lookAt(this._camTarget);
  }

  private checkProximity() {
    const checkPos = this.isDriving ? this.playerCar.group.position : this.playerPosition;
    let closestStation: StationData | null = null;
    let minDistance = 7.0; // Building entrance detection radius

    for (const station of this.stations) {
      const dist = checkPos.distanceTo(station.position);
      if (dist < minDistance) {
        minDistance = dist;
        closestStation = station;
      }
    }

    if (closestStation !== this.currentNearbyStation) {
      this.currentNearbyStation = closestStation;
      if (closestStation) soundEngine.playHover();
      if (this.onProximityChange) {
        this.onProximityChange(closestStation);
      }
    }
  }

  public destroy() {
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);

    if (this.container) {
      this.container.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }
}
