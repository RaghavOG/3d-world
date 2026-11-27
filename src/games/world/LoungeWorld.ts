import * as THREE from 'three';
import { GameId } from '@/lib/types';
import { soundEngine } from '@/lib/soundEngine';
import { VoxelAvatar } from './VoxelAvatar';
import { VoxelVehicle } from './VoxelVehicle';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { ChunkManager } from './ChunkManager';
import { TrafficManager } from './traffic/TrafficManager';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { CollisionSystem } from './physics/CollisionSystem';
import { VehiclePhysics } from './physics/VehiclePhysics';
import { PlayerPhysics } from './physics/PlayerPhysics';
import { NPCManager, WorldNPC } from './NPCManager';

export interface StationData {
  id: GameId;
  title: string;
  category: string;
  status: 'Playable' | 'In Development' | 'Planned';
  icon: string;
  position: THREE.Vector3;
  color: number;
  triggerRadius?: number;
  entrancePosition?: THREE.Vector3;
}

export class LoungeWorld {
  private container: HTMLElement | null = null;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer | null = null;
  private animFrameId: number | null = null;
  private clock: THREE.Clock;

  // Infinite Chunk Streamer
  public chunkManager!: ChunkManager;

  // Day / Night Cycle (Synchronized to live Indian Standard Time)
  private sunLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private hemisphereLight!: THREE.HemisphereLight;
  private sunMesh!: THREE.Mesh;
  private moonMesh!: THREE.Mesh;
  private starField!: THREE.Points;
  private clouds: THREE.Group[] = [];

  // Autonomous AI Traffic
  public trafficManager!: TrafficManager;

  // Player & Avatar
  public avatar!: VoxelAvatar;
  public playerPosition = new THREE.Vector3(0, 0, 14);
  public yaw = 0;
  public pitch = 0.22;
  public speed = 8.5;
  public isSprinting = false;
  public isJumping = false;
  public verticalVelocity = 0;

  // Driveable Sports Car & Physics
  public playerCar!: VoxelVehicle;
  public vehiclePhysics!: VehiclePhysics;
  public playerPhysics!: PlayerPhysics;
  public isDriving = false;
  public isNearCar = false;
  private carProximityRing!: THREE.Mesh;
  public isAutodrive = false;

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
  public onCarProximityChange?: (near: boolean) => void;
  public onTimeChange?: (hours: number, isNight: boolean) => void;
  public npcManager!: NPCManager;
  public onNpcChange?: (npc: WorldNPC | null) => void;

  // Pointer dragging
  private isPointerDown = false;
  private prevPointerX = 0;
  private prevPointerY = 0;

  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _moveDir = new THREE.Vector3();
  private _camTarget = new THREE.Vector3();

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 700);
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
        position: new THREE.Vector3(0, 0, -28),
        color: 0xf43f5e,
        triggerRadius: 22.0, // Large 10.5m stadium with portal at Z = -18.5
        entrancePosition: new THREE.Vector3(0, 0, -18.5),
      },
      {
        id: 'tictactoe-3d',
        title: '3D Cyber Arcade',
        category: 'Tabletop Arcade',
        status: 'Playable',
        icon: '❌⭕',
        position: new THREE.Vector3(-22, 0, -8),
        color: 0x00f0ff,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(-17, 0, -8),
      },
      {
        id: 'connect4-3d',
        title: '3D Connect 4',
        category: 'Tabletop',
        status: 'Playable',
        icon: '🔴🟡',
        position: new THREE.Vector3(-22, 0, 10),
        color: 0xf43f5e,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(-17, 0, 10),
      },
      {
        id: 'chess-3d',
        title: 'Grand Chess Pavilion',
        category: 'Tabletop',
        status: 'Planned',
        icon: '♟️',
        position: new THREE.Vector3(-22, 0, 28),
        color: 0xf59e0b,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(-17, 0, 28),
      },
      {
        id: 'tower-stacker',
        title: '3D Tower Stacker',
        category: 'Arcade',
        status: 'In Development',
        icon: '🧱',
        position: new THREE.Vector3(22, 0, -8),
        color: 0x10b981,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(17, 0, -8),
      },
      {
        id: 'air-hockey',
        title: 'Air Hockey Lounge',
        category: 'Sports',
        status: 'In Development',
        icon: '🏒',
        position: new THREE.Vector3(22, 0, 10),
        color: 0x38bdf8,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(17, 0, 10),
      },
      {
        id: 'bowling',
        title: 'Ten-Pin Bowling Palace',
        category: 'Sports',
        status: 'Planned',
        icon: '🎳',
        position: new THREE.Vector3(22, 0, 28),
        color: 0xa855f7,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(17, 0, 28),
      },
      {
        id: 'pool-8ball',
        title: '8-Ball Billiards Club',
        category: 'Sports',
        status: 'Planned',
        icon: '🎱',
        position: new THREE.Vector3(0, 0, 38),
        color: 0x059669,
        triggerRadius: 14.0,
        entrancePosition: new THREE.Vector3(0, 0, 32),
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.setupCelestialLighting();
    this.chunkManager = new ChunkManager(this.scene);
    this.trafficManager = new TrafficManager(this.scene, this.chunkManager);

    // Initialize Rapier 3D physics engine and static collision systems asynchronously
    PhysicsWorld.getInstance().init().then(() => {
      CollisionSystem.getInstance().initWorldColliders();
      this.vehiclePhysics = new VehiclePhysics(this.playerCar.group.position);
      this.playerPhysics = new PlayerPhysics(this.playerPosition);
      this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);
    });

    this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);

    this.spawnEntities();
    this.buildCentralPlaza();
    this.buildGameBuildings();
    this.buildVoxelClouds();
    this.npcManager = new NPCManager(this.scene);
    this.npcManager.onNpcProximityChange = (npc) => {
      if (this.onNpcChange) this.onNpcChange(npc);
    };
    this.loadRealisticGlbAssets();
    this.setupEventListeners();

    this.updateDayNightCycle(0);
    this.animate();
  }

  private async loadRealisticGlbAssets() {
    const loader = AssetLoader.getInstance();
    try {
      // 1. Preload all Kenney asset packs in parallel
      await loader.preloadAll();

      // 2. Mount authentic high-fidelity Roadster supercar model onto player vehicle
      const [roadsterBody, roadsterWheel] = await Promise.all([
        loader.loadRoadsterModel(),
        loader.loadRoadsterWheel(),
      ]);
      if (roadsterBody && roadsterWheel && roadsterBody.children.length > 0) {
        this.playerCar.setRoadsterModel(roadsterBody, roadsterWheel);
      } else {
        const carGlb = loader.cloneModel(ASSET_KEYS.SEDAN_SPORTS);
        if (carGlb) {
          this.playerCar.setCustomModel(carGlb);
        }
      }

      // Preload roadside verge markers
      await loader.loadVergeMarker();

      // 3. Refresh world chunks so realistic 3D assets instantly populate buildings, trees, and streetlamps
      this.chunkManager.refreshChunksWithAssets();
    } catch (err) {
      console.warn('Asset preloading note:', err);
    }
  }

  private setupCelestialLighting() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(this.ambientLight);

    this.hemisphereLight = new THREE.HemisphereLight(0x7dd3fc, 0x334155, 1.1);
    this.scene.add(this.hemisphereLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 300;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    const sunGeo = new THREE.SphereGeometry(7, 16, 16);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunMesh);

    const moonGeo = new THREE.SphereGeometry(5, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonMesh);

    const starCount = 650;
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 500;
      starPositions[i + 1] = 45 + Math.random() * 140;
      starPositions[i + 2] = (Math.random() - 0.5) * 500;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, transparent: true });
    this.starField = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starField);

    // Vast endless base foundation plane (1600m x 1600m)
    const groundGeo = new THREE.PlaneGeometry(1600, 1600);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0a1122,
      roughness: 0.9,
      metalness: 0.1,
    });
    const endlessFloor = new THREE.Mesh(groundGeo, groundMat);
    endlessFloor.rotation.x = -Math.PI / 2;
    endlessFloor.position.y = -0.02;
    endlessFloor.receiveShadow = true;
    this.scene.add(endlessFloor);

    // Smooth linear atmospheric fog matching the 240m active grid: chunks smoothly dissolve into sky
    this.scene.fog = new THREE.Fog(0x38bdf8, 120, 240);
  }

  private buildVoxelClouds() {
    this.clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    });

    const createCloud = (x: number, y: number, z: number) => {
      const cloudGroup = new THREE.Group();
      cloudGroup.position.set(x, y, z);

      const block1 = new THREE.Mesh(new THREE.BoxGeometry(10, 2.5, 6), cloudMat);
      const block2 = new THREE.Mesh(new THREE.BoxGeometry(6, 3.5, 5), cloudMat);
      block2.position.set(2, 0.5, 0);
      const block3 = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 4), cloudMat);
      block3.position.set(-3, -0.2, 1);

      cloudGroup.add(block1, block2, block3);
      this.scene.add(cloudGroup);
      this.clouds.push(cloudGroup);
    };

    createCloud(-40, 48, -30);
    createCloud(30, 52, -50);
    createCloud(-20, 45, 40);
    createCloud(50, 50, 30);
  }

  // Celestial Day / Night Cycle (Defaults to Bright Sunny 2:30 PM Daylight)
  public isManualTimeOverride = true;
  public timeOfDay = 14.5; // Default sunny afternoon

  public getISTTimeOfDay(): number {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utc + 3600000 * 5.5);
    return ist.getHours() + ist.getMinutes() / 60 + ist.getSeconds() / 3600;
  }

  public setTimeOfDay(hour: number) {
    this.isManualTimeOverride = true;
    this.timeOfDay = (hour + 24) % 24;
    this.applyDayNightLighting();
  }

  public toggleDayNight() {
    this.isManualTimeOverride = true;
    if (this.timeOfDay >= 13 && this.timeOfDay < 17) {
      // Switch from Sunny Day to Golden Sunset
      this.timeOfDay = 18.25;
    } else if (this.timeOfDay >= 17 && this.timeOfDay < 21) {
      // Switch from Sunset to Cyber Night
      this.timeOfDay = 22.0;
    } else {
      // Switch back to Bright Sunny Daylight!
      this.timeOfDay = 14.5;
    }
    soundEngine.playPlace('O');
    this.applyDayNightLighting();
  }

  private updateDayNightCycle(delta: number) {
    // Naturally advance time slowly (1 real second = ~1.6 in-game minutes, ~15 mins for full day)
    this.timeOfDay = (this.timeOfDay + delta * (24 / 900)) % 24;
    this.applyDayNightLighting();
  }

  private applyDayNightLighting() {
    const currentZ = this.isDriving ? this.playerCar.group.position.z : this.playerPosition.z;

    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const distance = 180;

    const sunX = Math.cos(angle) * distance;
    const sunY = Math.sin(angle) * distance;
    this.sunMesh.position.set(sunX, sunY, currentZ - 25);
    this.sunLight.position.copy(this.sunMesh.position);
    this.sunLight.target.position.set(0, 0, currentZ);
    this.sunLight.target.updateMatrixWorld();

    this.moonMesh.position.set(-sunX, -sunY, currentZ - 25);

    const isNight = this.timeOfDay < 5.5 || this.timeOfDay > 19.3;
    const isSunset = this.timeOfDay >= 17.2 && this.timeOfDay <= 19.3;
    const isSunrise = this.timeOfDay >= 5.2 && this.timeOfDay <= 6.8;

    if (isNight) {
      this.scene.background = new THREE.Color(0x1e293b);
      if (this.scene.fog) {
        this.scene.fog.color.set(0x1e293b);
        const f = this.scene.fog as THREE.Fog;
        f.near = 140;
        f.far = 340;
      }
      this.ambientLight.color.set(0xcfd8dc);
      this.ambientLight.intensity = 1.35;
      if (this.hemisphereLight) {
        this.hemisphereLight.color.set(0x90caf9);
        this.hemisphereLight.groundColor.set(0x455a64);
        this.hemisphereLight.intensity = 1.6;
      }
      this.sunLight.color.set(0x93c5fd);
      this.sunLight.intensity = 1.8;
      this.starField.visible = true;

      this.playerCar.leftHeadlightSpot.intensity = 16;
      this.playerCar.rightHeadlightSpot.intensity = 16;
    } else if (isSunset || isSunrise) {
      this.scene.background = new THREE.Color(0xf97316);
      if (this.scene.fog) {
        this.scene.fog.color.set(0xc2410c);
        const f = this.scene.fog as THREE.Fog;
        f.near = 110;
        f.far = 230;
      }
      this.ambientLight.color.set(0xfb923c);
      this.ambientLight.intensity = 0.6;
      if (this.hemisphereLight) {
        this.hemisphereLight.color.set(0xfb923c);
        this.hemisphereLight.groundColor.set(0x451a03);
        this.hemisphereLight.intensity = 1.1;
      }
      this.sunLight.color.set(0xfed7aa);
      this.sunLight.intensity = 1.6;
      this.starField.visible = false;
    } else {
      this.scene.background = new THREE.Color(0x38bdf8);
      if (this.scene.fog) {
        this.scene.fog.color.set(0x7dd3fc);
        const f = this.scene.fog as THREE.Fog;
        f.near = 160;
        f.far = 380;
      }
      this.ambientLight.color.set(0xffffff);
      this.ambientLight.intensity = 0.95;
      if (this.hemisphereLight) {
        this.hemisphereLight.color.set(0x7dd3fc);
        this.hemisphereLight.groundColor.set(0x334155);
        this.hemisphereLight.intensity = 1.35;
      }
      this.sunLight.color.set(0xfffbeb);
      this.sunLight.intensity = 2.4;
      this.starField.visible = false;

      this.playerCar.leftHeadlightSpot.intensity = 0.5;
      this.playerCar.rightHeadlightSpot.intensity = 0.5;
    }

    if (this.onTimeChange) {
      this.onTimeChange(this.timeOfDay, isNight);
    }
  }

  private spawnEntities() {
    this.avatar = new VoxelAvatar({
      skinColor: 0xffdbac,
      hoodieColor: 0x00f0ff,
      pantsColor: 0x1e293b,
      hairColor: 0x332211,
      headphoneColor: 0xf43f5e,
    });
    this.avatar.group.position.copy(this.playerPosition);
    // Soft personal illumination light around avatar so walking on foot at night is never dark
    const avatarAura = new THREE.PointLight(0x38bdf8, 1.2, 14, 1.2);
    avatarAura.position.set(0, 1.5, 0);
    this.avatar.group.add(avatarAura);
    this.scene.add(this.avatar.group);

    this.playerCar = new VoxelVehicle(0x00f0ff);
    this.playerCar.group.position.set(3.5, 0, 10);
    this.scene.add(this.playerCar.group);

    const ringGeo = new THREE.RingGeometry(2.4, 2.7, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide });
    this.carProximityRing = new THREE.Mesh(ringGeo, ringMat);
    this.carProximityRing.rotation.x = -Math.PI / 2;
    this.carProximityRing.position.set(3.5, 0.04, 10);
    this.scene.add(this.carProximityRing);
  }

  private buildCentralPlaza() {
    const plazaGroup = new THREE.Group();
    plazaGroup.position.set(0, 0, 0);

    // 1. Cobblestone Plaza Disc
    const plazaGeo = new THREE.CylinderGeometry(20, 20.5, 0.2, 48);
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2,
    });
    const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
    plazaMesh.position.y = 0.05;
    plazaMesh.receiveShadow = true;
    plazaGroup.add(plazaMesh);

    // Outer decorative border ring
    const borderGeo = new THREE.RingGeometry(19.2, 20.2, 48);
    const borderMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    const borderMesh = new THREE.Mesh(borderGeo, borderMat);
    borderMesh.rotation.x = -Math.PI / 2;
    borderMesh.position.y = 0.16;
    plazaGroup.add(borderMesh);

    // 2. Grand Central Fountain
    const fountainGroup = new THREE.Group();
    fountainGroup.position.set(0, 0.15, 0);

    // Outer Basin
    const basinGeo = new THREE.CylinderGeometry(5.2, 5.6, 0.7, 32);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.3 });
    const basinMesh = new THREE.Mesh(basinGeo, stoneMat);
    basinMesh.position.y = 0.35;
    basinMesh.castShadow = true;
    fountainGroup.add(basinMesh);

    // Water Surface
    const waterGeo = new THREE.CylinderGeometry(4.8, 4.8, 0.1, 32);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      roughness: 0.1,
      metalness: 0.8,
      transparent: true,
      opacity: 0.8,
      emissive: 0x0891b2,
      emissiveIntensity: 0.4,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.65;
    fountainGroup.add(waterMesh);

    // Center Tiered Pedestal
    const tierGeo = new THREE.CylinderGeometry(1.4, 1.8, 1.5, 24);
    const tierMesh = new THREE.Mesh(tierGeo, stoneMat);
    tierMesh.position.y = 1.45;
    tierMesh.castShadow = true;
    fountainGroup.add(tierMesh);

    // Top Basin Bowl
    const topBowlGeo = new THREE.CylinderGeometry(2.2, 1.0, 0.5, 24);
    const topBowlMesh = new THREE.Mesh(topBowlGeo, stoneMat);
    topBowlMesh.position.y = 2.45;
    fountainGroup.add(topBowlMesh);

    // Glowing Water Spout
    const spoutGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.2, 16);
    const spoutMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const spoutMesh = new THREE.Mesh(spoutGeo, spoutMat);
    spoutMesh.position.y = 3.1;
    fountainGroup.add(spoutMesh);

    plazaGroup.add(fountainGroup);

    // 3. Park Benches around the fountain
    const benchPositions = [
      { x: 0, z: 8.5, rotY: Math.PI },
      { x: 0, z: -8.5, rotY: 0 },
      { x: 8.5, z: 0, rotY: -Math.PI / 2 },
      { x: -8.5, z: 0, rotY: Math.PI / 2 },
    ];
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const benchLegMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    benchPositions.forEach((bp) => {
      const bench = new THREE.Group();
      bench.position.set(bp.x, 0.15, bp.z);
      bench.rotation.y = bp.rotY;

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.6), benchWoodMat);
      seat.position.y = 0.45;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.1), benchWoodMat);
      back.position.set(0, 0.75, -0.25);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.55), benchLegMat);
      leg1.position.set(-1.0, 0.22, 0);
      const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.55), benchLegMat);
      leg2.position.set(1.0, 0.22, 0);

      bench.add(seat, back, leg1, leg2);
      plazaGroup.add(bench);
    });

    // 4. Direction Signpost Obelisks
    const directions = [
      { x: 0, z: 15.0, rotY: 0, label: '⬆ NORTH: WWE COLOSSEUM' },
      { x: -15.0, z: 0, rotY: Math.PI / 2, label: '⬅ WEST: CYBER ARCADE' },
      { x: 15.0, z: 0, rotY: -Math.PI / 2, label: '➡ EAST: CONNECT 4 ARENA' },
      { x: 0, z: -15.0, rotY: Math.PI, label: '⬇ SOUTH: CHESS & LEISURE' },
    ];
    directions.forEach((dir) => {
      const post = new THREE.Group();
      post.position.set(dir.x, 0.15, dir.z);
      post.rotation.y = dir.rotY;

      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.3), stoneMat);
      pole.position.y = 1.6;
      post.add(pole);

      const signCanvas = document.createElement('canvas');
      signCanvas.width = 256;
      signCanvas.height = 64;
      const sctx = signCanvas.getContext('2d')!;
      sctx.fillStyle = '#0f172a';
      sctx.fillRect(0, 0, 256, 64);
      sctx.strokeStyle = '#00f0ff';
      sctx.lineWidth = 4;
      sctx.strokeRect(2, 2, 252, 60);
      sctx.fillStyle = '#ffffff';
      sctx.font = 'bold 15px sans-serif';
      sctx.textAlign = 'center';
      sctx.fillText(dir.label, 128, 38);

      const signTex = new THREE.CanvasTexture(signCanvas);
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 0.6),
        new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
      );
      signMesh.position.y = 2.8;
      post.add(signMesh);

      plazaGroup.add(post);
    });

    this.scene.add(plazaGroup);
  }

  private buildGameBuildings() {
    this.stationObjects = [];

    this.stations.forEach((st) => {
      const group = new THREE.Group();
      group.position.copy(st.position);

      if (st.id === 'wwe-fighters') {
        const arenaMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.4,
          metalness: 0.7,
        });
        const stadium = new THREE.Mesh(new THREE.CylinderGeometry(9, 10.5, 4.5, 32), arenaMat);
        stadium.position.y = 2.25;
        stadium.castShadow = true;
        group.add(stadium);

        const portal = new THREE.Mesh(
          new THREE.BoxGeometry(4.5, 3.8, 2),
          new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.8 })
        );
        portal.position.set(0, 1.9, 9.5);
        group.add(portal);

        // Glowing red neon entrance ring on ground
        const entryRingGeo = new THREE.RingGeometry(2.2, 2.7, 32);
        const entryRingMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide });
        const entryRing = new THREE.Mesh(entryRingGeo, entryRingMat);
        entryRing.rotation.x = -Math.PI / 2;
        entryRing.position.set(0, 0.05, 9.5);
        group.add(entryRing);

        const spot = new THREE.SpotLight(0xf43f5e, 5, 40, Math.PI / 4);
        spot.position.set(0, 16, 0);
        group.add(spot);
      } else {
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(8, 7, 8),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 })
        );
        bldg.position.y = 3.5;
        bldg.castShadow = true;
        group.add(bldg);

        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(6, 4.5, 0.2),
          new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.55 })
        );
        glass.position.set(0, 2.8, 4.01);
        group.add(glass);

        // Entrance ring
        const ringGeo = new THREE.RingGeometry(1.8, 2.2, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color: st.color, side: THREE.DoubleSide });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.set(0, 0.05, 4.5);
        group.add(ringMesh);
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
        new THREE.PlaneGeometry(3.6, 1.8),
        new THREE.MeshBasicMaterial({ map: billboardTex, transparent: true })
      );
      if (st.id === 'wwe-fighters') {
        billboard.position.set(0, 4.6, 10.6); // Position directly over entrance arch!
      } else {
        billboard.position.set(0, 6.2, 4.2);
      }
      billboard.name = 'billboard';
      group.add(billboard);

      this.scene.add(group);
      this.stationObjects.push(group);
    });
  }

  public toggleDriveMode() {
    if (this.isDriving) {
      this.isDriving = false;
      soundEngine.stopCarEngine();
      this.avatar.setSittingPose(false);
      this.scene.add(this.avatar.group);

      const exitPos = this.playerCar.group.position.clone().add(new THREE.Vector3(-2.6, 0, 0));
      this.playerPosition.copy(exitPos);
      this.avatar.group.position.copy(this.playerPosition);
      this.avatar.group.visible = true;

      if (this.playerPhysics) {
        this.playerPhysics.setPosition(exitPos.x, exitPos.y, exitPos.z);
      }

      if (this.onDrivingChange) this.onDrivingChange(false);
    } else {
      this.isDriving = true;
      soundEngine.startCarEngine();
      this.avatar.setSittingPose(true);
      this.avatar.group.position.set(0, 0.35, -0.4);
      this.playerCar.group.add(this.avatar.group);

      if (this.vehiclePhysics) {
        const carPos = this.playerCar.group.position;
        this.vehiclePhysics.setPosition(carPos.x, carPos.y, carPos.z, this.playerCar.group.rotation.y);
      }

      if (this.onDrivingChange) this.onDrivingChange(true);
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
    if (e.code === 'KeyT') {
      this.toggleDayNight();
      return;
    }
    if (e.code === 'KeyM') {
      soundEngine.toggleCarMute();
      return;
    }
    if (e.code === 'KeyC' && this.isDriving) {
      this.isAutodrive = !this.isAutodrive;
      soundEngine.playPlace(this.isAutodrive ? 'O' : 'X');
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
        } else {
          this.keys.jump = true;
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
        this.keys.jump = false;
        soundEngine.setTireScreech(false);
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
    this.pitch = Math.max(-0.25, Math.min(Math.PI / 3, this.pitch));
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
    const landingPos = station.entrancePosition
      ? (station.id === 'wwe-fighters'
          ? station.entrancePosition.clone().add(new THREE.Vector3(0, 0, 3.5)) // 3.5m in front of red portal
          : station.entrancePosition.clone().add(new THREE.Vector3(3.0, 0, 0)))
      : station.position.clone().add(new THREE.Vector3(0, 0, 10));

    if (this.isDriving) {
      this.playerCar.group.position.copy(landingPos);
      this.playerCar.speed = 0;
      if (this.vehiclePhysics) {
        this.vehiclePhysics.setPosition(landingPos.x, landingPos.y, landingPos.z, 0);
      }
    } else {
      this.playerPosition.copy(landingPos);
      this.avatar.group.position.copy(this.playerPosition);
      if (this.playerPhysics) {
        this.playerPhysics.setPosition(this.playerPosition.x, this.playerPosition.y, this.playerPosition.z);
      }
    }

    this.checkProximity();
  }

  public teleportToPosition(x: number, y: number, z: number) {
    soundEngine.playPlace('X');
    const landingPos = new THREE.Vector3(x, 0, z);
    if (this.isDriving) {
      this.playerCar.group.position.copy(landingPos);
      this.playerCar.speed = 0;
      if (this.vehiclePhysics) {
        this.vehiclePhysics.setPosition(landingPos.x, landingPos.y, landingPos.z, 0);
      }
    } else {
      this.playerPosition.copy(landingPos);
      this.avatar.group.position.copy(this.playerPosition);
      if (this.playerPhysics) {
        this.playerPhysics.setPosition(landingPos.x, landingPos.y, landingPos.z);
      }
    }
    this.checkProximity();
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = Math.min(this.clock.getDelta(), 0.05);

    // 1. Step Rapier 3D Physics engine
    PhysicsWorld.getInstance().step(delta);

    // 2. Process time-sliced background chunk queue (zero-lag 60 FPS)
    this.chunkManager.processChunkQueue();

    this.updateDayNightCycle(delta);

    const currentZ = this.isDriving ? this.playerCar.group.position.z : this.playerPosition.z;

    this.clouds.forEach((c, idx) => {
      c.position.x += delta * 1.5;
      if (c.position.x > 140) c.position.x = -140;
      // Drift clouds with player Z coordinate so skies are always populated
      if (Math.abs(c.position.z - currentZ) > 160) {
        c.position.z = currentZ + ((idx % 4) - 1.5) * 45;
      }
    });

    if (this.isDriving) {
      this.updateDriving(delta);
    } else {
      this.updateWalking(delta);
    }

    // 3. Step autonomous AI traffic simulation across road network
    const activePos = this.isDriving ? this.playerCar.group.position : this.playerPosition;
    if (this.trafficManager) {
      this.trafficManager.update(delta, activePos, this.isDriving);
    }

    this.checkProximity();
    this.npcManager?.update(delta, activePos, this.camera.position);

    if (this.carProximityRing) {
      this.carProximityRing.visible = !this.isDriving;
      if (!this.isDriving) {
        const scale = 1.0 + Math.sin(Date.now() * 0.005) * 0.1;
        this.carProximityRing.scale.set(scale, scale, 1);
      }
    }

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

    if (this.isAutodrive) {
      throttle = 1;
      const currentX = this.playerCar.group.position.x;
      const targetX = 4.4;
      steer = Math.max(-0.35, Math.min(0.35, (targetX - currentX) * 0.18));
    }

    if (this.vehiclePhysics) {
      this.vehiclePhysics.update(
        delta,
        throttle,
        steer,
        this.keys.handbrake,
        this.playerCar.group,
        this.isSprinting
      );
      this.playerCar.speed = this.vehiclePhysics.speed;
      this.playerCar.maxSpeed = this.vehiclePhysics.isBoosting
        ? this.vehiclePhysics.boostSpeed
        : this.vehiclePhysics.maxSpeed;
      this.playerCar.updateDriftSmoke(delta, this.vehiclePhysics.isDrifting);
      this.playerCar.setBrakingState(throttle < 0 || this.keys.handbrake);
    } else {
      this.playerCar.update(delta, throttle, steer, this.keys.handbrake);
    }

    const throttleRatio = Math.abs(throttle);
    const speedRatio = Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed;
    soundEngine.updateCarEngine(throttleRatio, speedRatio);

    const isDrifting = this.vehiclePhysics
      ? this.vehiclePhysics.isDrifting
      : (this.keys.handbrake && Math.abs(this.playerCar.speed) > 4.5);
    soundEngine.setTireScreech(isDrifting);

    if ((this.keys.handbrake || (throttle < 0 && this.playerCar.speed > 8.0)) && Math.abs(this.playerCar.speed) > 5.0) {
      soundEngine.playTireBrakeSound();
    }

    // 2D Predictive streaming ahead
    const carRotY = this.playerCar.group.rotation.y;
    const speedX = Math.sin(carRotY) * this.playerCar.speed;
    const speedZ = Math.cos(carRotY) * this.playerCar.speed;
    this.chunkManager.updatePlayerPosition(
      this.playerCar.group.position.x,
      this.playerCar.group.position.z,
      speedX,
      speedZ
    );

    this.carProximityRing.position.copy(this.playerCar.group.position);
    this.carProximityRing.position.y = 0.04;

    const carPos = this.playerCar.group.position;
    const carRot = this.playerCar.group.rotation.y;

    const followDist = 8.5 + (Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed) * 3.5;
    const camOffset = new THREE.Vector3(
      -Math.sin(carRot) * followDist,
      3.8,
      -Math.cos(carRot) * followDist
    );

    // Smooth trailing chase camera interpolation (AAA feel)
    const targetCamPos = carPos.clone().add(camOffset);
    this.camera.position.lerp(targetCamPos, Math.min(1.0, delta * 9.0));
    this._camTarget.lerp(carPos.clone().add(new THREE.Vector3(0, 1.3, 0)), Math.min(1.0, delta * 12.0));
    this.camera.lookAt(this._camTarget);
  }

  private updateWalking(delta: number) {
    const targetSpeed = (this.isSprinting ? this.speed * 1.6 : this.speed);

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
    if (isMoving) this._moveDir.normalize();

    let isGrounded = true;

    if (this.playerPhysics) {
      const res = this.playerPhysics.update(
        delta,
        this._moveDir,
        isMoving ? targetSpeed : 0,
        this.keys.jump,
        this.avatar.group
      );
      isGrounded = res.isGrounded;
      this.playerPosition.copy(this.avatar.group.position);
    } else {
      if (isMoving) {
        this.playerPosition.addScaledVector(this._moveDir, targetSpeed * delta);
      }
      this.avatar.group.position.copy(this.playerPosition);
    }

    if (isMoving) {
      const targetAngle = Math.atan2(this._moveDir.x, this._moveDir.z);
      this.avatar.group.rotation.y = THREE.MathUtils.lerp(
        this.avatar.group.rotation.y,
        targetAngle,
        delta * 12
      );
    }

    this.avatar.update(delta, isMoving, this.isSprinting, !isGrounded);
    this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);

    // Follow camera with smooth interpolation
    const camOffset = new THREE.Vector3(
      Math.sin(this.yaw) * this.cameraDistance * Math.cos(this.pitch),
      this.cameraHeight + Math.sin(this.pitch) * this.cameraDistance,
      Math.cos(this.yaw) * this.cameraDistance * Math.cos(this.pitch)
    );

    const targetWalkCam = this.playerPosition.clone().add(camOffset);
    this.camera.position.lerp(targetWalkCam, Math.min(1.0, delta * 12.0));
    this._camTarget.lerp(this.playerPosition.clone().add(new THREE.Vector3(0, 1.4, 0)), Math.min(1.0, delta * 14.0));
    this.camera.lookAt(this._camTarget);
  }

  private checkProximity() {
    const checkPos = this.isDriving ? this.playerCar.group.position : this.playerPosition;

    if (!this.isDriving) {
      const carDist = this.playerPosition.distanceTo(this.playerCar.group.position);
      const nearCar = carDist < 6.5;
      if (nearCar !== this.isNearCar) {
        this.isNearCar = nearCar;
        if (this.onCarProximityChange) this.onCarProximityChange(nearCar);
      }
    }

    let closestStation: StationData | null = null;
    let minDistance = Infinity;

    for (const station of this.stations) {
      const maxRadius = station.triggerRadius ?? 14.0;
      const distToCenter = checkPos.distanceTo(station.position);
      const distToEntrance = station.entrancePosition ? checkPos.distanceTo(station.entrancePosition) : Infinity;
      const effectiveDist = Math.min(distToCenter, distToEntrance);

      if (effectiveDist < maxRadius && effectiveDist < minDistance) {
        minDistance = effectiveDist;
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

    this.npcManager?.dispose();
    this.trafficManager?.dispose();
    this.vehiclePhysics?.destroy();
    this.playerPhysics?.destroy();
    CollisionSystem.getInstance().clearAll();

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
