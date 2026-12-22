import * as THREE from 'three';
import { PostFX } from './PostFX';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createNightCityEnvironment, surfaceUniforms } from './SurfaceMaterials';
import { buildRingRoad, getRingLanes } from './RingRoad';
import { buildHarborCanal } from './HarborCanal';
import { buildWorldExtras, STUNT_RAMPS, SPEED_TRAPS } from './WorldExtras';
import { buildGoldenOrbsGroup, GOLDEN_ORBS, CITY_MISSIONS, CityMissionDef } from './CityMissions';
import {
  getProgression,
  recordOrbCollected,
  recordRampStunt,
  recordSpeedTrapHit,
  recordMissionCompleted,
  addCoinsAndXp,
} from '@/lib/progression';
import { CITY_LANDMARKS, CityLandmarkDef, buildLandmarkMesh } from './CityLandmarks';
import { GameId } from '@/lib/types';
import { soundEngine } from '@/lib/soundEngine';
import { mcpBridge } from '@/lib/mcpBridge';
import { VoxelAvatar } from './VoxelAvatar';
import { VoxelVehicle } from './VoxelVehicle';
import { AssetLoader, ASSET_KEYS } from './AssetLoader';
import { ChunkManager } from './ChunkManager';
import { TrafficManager } from './traffic/TrafficManager';
import { TrafficVehicle, WorldRoadLane } from './traffic/TrafficVehicle';
import { PhysicsWorld } from './physics/PhysicsWorld';
import { CollisionSystem } from './physics/CollisionSystem';
import { VehiclePhysics } from './physics/VehiclePhysics';
import { CAR_SPECS, CarSpec } from './physics/CarSpecs';
import type RAPIER from '@dimforge/rapier3d-compat';
import { PlayerPhysics } from './physics/PlayerPhysics';
import { NPCManager, WorldNPC } from './NPCManager';
import { RivalAgentManager } from './RivalAgentManager';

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

  // Player & Avatar (Spawn on the Scenic Grand Highway Overlook)
  public avatar!: VoxelAvatar;
  private playerNameplate: THREE.Sprite | null = null;
  public playerPosition = new THREE.Vector3(47.2, 0, 145.0);
  public yaw = Math.PI - 0.22;
  public pitch = 0.14;
  public speed = 8.5;
  public isSprinting = false;
  public mobileSprinting = false;
  public isJumping = false;
  public verticalVelocity = 0;

  // Driveable Sports Car & Physics
  /** Currently relevant car: the one being driven, otherwise the nearest one */
  public playerCar!: VoxelVehicle;
  public activeSpec: CarSpec = CAR_SPECS[0];
  public cars: { car: VoxelVehicle; spec: CarSpec; parkedBody: RAPIER.RigidBody | null; isHijacked?: boolean }[] = [];
  public nearCarName = '';
  public isNearTrafficCar = false;
  public readonly carEnterRange = 3.2;
  public readonly trafficHijackRange = 4.0;
  private nearTrafficCar: TrafficVehicle | null = null;
  private hijackAnim: {
    t: number;
    duration: number;
    startPos: THREE.Vector3;
    targetEntry: { car: VoxelVehicle; spec: CarSpec; parkedBody: RAPIER.RigidBody | null };
  } | null = null;
  public vehiclePhysics!: VehiclePhysics;
  public playerPhysics!: PlayerPhysics;
  public isDriving = false;
  public isNearCar = false;
  private carProximityRing!: THREE.Mesh;
  public isAutodrive = false;
  public activeAutodriveLane: WorldRoadLane | null = null;
  public autodriveTarget: THREE.Vector3 | null = null;
  public autodriveTargetLabel: string | null = null;
  public playerHealth = 100;
  public staminaBoostTimer = 0;
  private lastFuelRechargeAt = 0;
  private lastMedicalHealAt = 0;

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
  public inputPaused = false;
  public virtualJoystick = { x: 0, y: 0 };

  // Stations & Proximity
  public stations: StationData[] = [];
  public stationObjects: THREE.Group[] = [];
  public currentNearbyStation: StationData | null = null;
  public currentNearbyLandmark: CityLandmarkDef | null = null;
  public onProximityChange?: (station: StationData | null) => void;
  public onLandmarkChange?: (landmark: CityLandmarkDef | null) => void;
  public onDrivingChange?: (isDriving: boolean) => void;
  public onCarProximityChange?: (near: boolean, carName?: string, isTraffic?: boolean) => void;
  public onOpenGarageModal?: () => void;
  public onTimeChange?: (hours: number, isNight: boolean) => void;
  public npcManager!: NPCManager;
  public rivalManager!: RivalAgentManager;
  public onNpcChange?: (npc: WorldNPC | null) => void;
  public onHintMessage?: (msg: string) => void;
  public onWorldReady?: () => void;
  public onWaypointArrived?: () => void;

  private rooftopSpinners: THREE.Object3D[] = [];
  private speedTrapPulses: THREE.Mesh[] = [];
  private lastRampLaunchAt = 0;
  private lastTrapFlashAt = 0;
  private bestTrapKmh = 0;
  private waypointBeaconGroup: THREE.Group | null = null;
  private activeWaypoint: { x: number; z: number; label: string } | null = null;
  private orbsGroup: THREE.Group | null = null;
  private orbMeshes: Map<string, THREE.Mesh> = new Map();
  private activeMission: { def: CityMissionDef; timeLeft: number } | null = null;
  public onMissionUpdate?: (mission: { id: string; title: string; dropoffLabel: string; dropoffX: number; dropoffZ: number; timeLeft: number } | null) => void;

  // Live Online Co-Op Friend inside 3D City
  private remoteFriend: {
    group: THREE.Group;
    avatar: VoxelAvatar;
    vehicle: VoxelVehicle;
    carSpecId: string;
    paintHex: number | null;
    nameplate: THREE.Mesh;
    playerName: string;
    targetX: number;
    targetZ: number;
    targetYaw: number;
    speed: number;
    isDriving: boolean;
  } | null = null;

  // Pointer dragging
  private activeCameraPointerId: number | null = null;
  private isPointerDown = false;
  private prevPointerX = 0;
  private prevPointerY = 0;

  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _moveDir = new THREE.Vector3();
  private _camTarget = new THREE.Vector3();
  private _seatTarget = new THREE.Vector3();
  private _spectateDesiredPos = new THREE.Vector3();
  private _spectateLookTarget = new THREE.Vector3();
  private _bgColor = new THREE.Color(0x38bdf8);
  private stationBillboards: THREE.Object3D[] = [];
  private dayNightAccum = 0;
  private lastReportedTimeMin = -1;
  private lastReportedNight: boolean | null = null;
  private lastReportedMissionSec = -1;
  public qualityMode: 'auto' | 'smooth' | 'high' = 'auto';
  private postfx: PostFX | null = null;
  private dayEnvMap: THREE.Texture | null = null;
  private nightEnvMap: THREE.Texture | null = null;
  private wetTarget = 0;
  private perfAccum = 0;
  private perfFrames = 0;
  private autoPerfTier = 0; // 0 = balanced, 1 = low-res, 2 = shadows-off

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = this._bgColor;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 420);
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
        position: new THREE.Vector3(0, 0, -85),
        color: 0xf43f5e,
        triggerRadius: 22.0,
        entrancePosition: new THREE.Vector3(0, 0, -74),
      },
      {
        id: 'tictactoe-3d',
        title: '3D Cyber Arcade',
        category: 'Tabletop Arcade',
        status: 'Playable',
        icon: '❌⭕',
        position: new THREE.Vector3(-75, 0, -35),
        color: 0x00f0ff,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-65, 0, -35),
      },
      {
        id: 'connect4-3d',
        title: '3D Connect 4',
        category: 'Tabletop',
        status: 'Playable',
        icon: '🔴🟡',
        position: new THREE.Vector3(75, 0, -35),
        color: 0xf43f5e,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(65, 0, -35),
      },
      {
        id: 'chess-3d',
        title: 'Grand Chess Pavilion',
        category: 'Tabletop',
        status: 'Playable',
        icon: '♟️',
        position: new THREE.Vector3(-82, 0, 72),
        color: 0xf59e0b,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-82, 0, 60),
      },
      {
        id: 'tower-stacker',
        title: '3D Tower Stacker',
        category: 'Arcade',
        status: 'Playable',
        icon: '🧱',
        position: new THREE.Vector3(-155, 0, -78),
        color: 0x10b981,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-145, 0, -78),
      },
      {
        id: 'air-hockey',
        title: 'Air Hockey Lounge',
        category: 'Sports',
        status: 'Playable',
        icon: '🏒',
        position: new THREE.Vector3(155, 0, -78),
        color: 0x38bdf8,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(145, 0, -78),
      },
      {
        id: 'bowling',
        title: 'Ten-Pin Bowling Palace',
        category: 'Sports',
        status: 'Playable',
        icon: '🎳',
        position: new THREE.Vector3(155, 0, 82),
        color: 0xa855f7,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(155, 0, 70),
      },
      {
        id: 'pool-8ball',
        title: '8-Ball Billiards Club',
        category: 'Sports',
        status: 'Playable',
        icon: '🎱',
        position: new THREE.Vector3(-15, 0, -155),
        color: 0x059669,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-15, 0, -143),
      },
      {
        id: 'darts-501',
        title: 'Darts 501 Bullseye Club',
        category: 'Target & Alley',
        status: 'Playable',
        icon: '🎯',
        position: new THREE.Vector3(-18, 0, 128),
        color: 0xf43f5e,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-18, 0, 116),
      },
      {
        id: 'mini-golf',
        title: '3D Mini Golf Greens',
        category: 'Sports & Physics',
        status: 'Playable',
        icon: '⛳',
        position: new THREE.Vector3(112, 0, -160),
        color: 0x22c55e,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(112, 0, -148),
      },
      {
        id: 'table-tennis',
        title: 'Ping-Pong Smash Arena',
        category: 'Sports & Physics',
        status: 'Playable',
        icon: '🏓',
        position: new THREE.Vector3(-160, 0, 118),
        color: 0x0ea5e9,
        triggerRadius: 16.0,
        entrancePosition: new THREE.Vector3(-148, 0, 118),
      },
    ];
  }

  public init(container: HTMLElement) {
    this.container = container;
    const width = container.clientWidth;
    const height = container.clientHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: window.innerWidth >= 768,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    const maxDpr = window.innerWidth < 900 ? 1.0 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // Image-based lighting: a pre-filtered environment map gives metal/glossy materials
    // (car paint, glass, chrome) something to reflect. Without it, metalness 0.8 paint
    // rendered near-black and flat. Generated once on the GPU, no texture download.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.dayEnvMap = envTex;
    // Night: dark sky ringed by sodium lamps / neon, so wet roads & paint reflect city light
    this.nightEnvMap = pmrem.fromScene(createNightCityEnvironment(), 0.02).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.7;
    pmrem.dispose();
    this.postfx = new PostFX(this.renderer, this.scene, this.camera);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.onResize();

    this.setupCelestialLighting();
    this.chunkManager = new ChunkManager(this.scene);
    this.trafficManager = new TrafficManager(this.scene, this.chunkManager);

    // Initialize Rapier 3D physics engine and static collision systems asynchronously
    PhysicsWorld.getInstance().init().then(() => {
      const collisions = CollisionSystem.getInstance();
      collisions.initWorldColliders();
      this.stations.forEach((st) => {
        collisions.registerStation(st.id, st.position.x, st.position.z, st.id === 'wwe-fighters' ? 'cylinder' : 'box');
      });
      CITY_LANDMARKS.forEach((lm) => {
        collisions.registerCivicLandmark(lm.x, lm.z, lm.width, lm.height, lm.depth, lm.yaw);
      });
      this.vehiclePhysics = new VehiclePhysics(this.cars[0].car.group.position, this.cars[0].spec);
      this.syncGarageUpgrades();
      this.playerPhysics = new PlayerPhysics(this.playerPosition);
      this.cars.forEach((c) => this.parkCar(c));
      // Chunks streamed in before Rapier finished loading have no colliders yet - rebuild them
      this.chunkManager.refreshChunksWithAssets();
      this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);
    });

    this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);

    this.spawnEntities();
    this.buildCentralPlaza();
    this.buildWelcomeBillboard();
    this.scene.add(buildRingRoad());
    this.scene.add(buildHarborCanal().group);
    const extras = buildWorldExtras();
    this.speedTrapPulses = extras.pulses;
    this.scene.add(extras.group);
    const orbsBuilt = buildGoldenOrbsGroup(getProgression().orbsCollected);
    this.orbsGroup = orbsBuilt.group;
    this.orbMeshes = orbsBuilt.orbMeshes;
    this.scene.add(this.orbsGroup);
    this.buildGameBuildings();
    this.buildCityLandmarks();
    this.buildVoxelClouds();
    this.npcManager = new NPCManager(this.scene);
    this.npcManager.onNpcProximityChange = (npc) => {
      if (this.onNpcChange) this.onNpcChange(npc);
    };
    this.rivalManager = new RivalAgentManager(this.scene);
    this.loadRealisticGlbAssets();
    this.setupEventListeners();

    this.updateDayNightCycle(0);
    this.animate();

    // Signal world is playable immediately while GLB packs & distant chunks stream in background
    requestAnimationFrame(() => {
      this.chunkManager.processChunkQueue();
      this.onWorldReady?.();
    });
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
        this.cars[0].car.setRoadsterModel(roadsterBody, roadsterWheel);
      } else {
        const carGlb = loader.cloneModel(ASSET_KEYS.SEDAN_SPORTS);
        if (carGlb) {
          this.cars[0].car.setCustomModel(carGlb);
        }
      }

      // 2b. Mount GLB bodies, accent tints & police lightbars on garage cars & warm fit cache
      this.cars.forEach((entry) => {
        if (entry.spec.hasPoliceLightbar) {
          entry.car.attachPoliceLightbar();
        }
        if (!entry.spec.modelKey) return;
        const glb = loader.cloneModel(entry.spec.modelKey);
        if (glb) {
          entry.car.setCustomModel(glb, entry.spec.modelLength ?? 4.5, entry.spec.modelKey);
          if (entry.spec.accentTint) {
            entry.car.applyAccentTint(entry.spec.accentTint);
          }
        }
      });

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

  public setQualityMode(mode: 'auto' | 'smooth' | 'high') {
    this.qualityMode = mode;
    if (!this.renderer) return;
    if (mode === 'high') {
      this.autoPerfTier = 0;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.chunkManager.activeRadius = 2;
      this.postfx?.setEnabled(true);
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.map?.dispose();
      (this.sunLight.shadow as { map: THREE.WebGLRenderTarget | null }).map = null; // re-allocated at the new size
      this.onResize();
      this.applyDayNightLighting();
    } else if (mode === 'smooth') {
      this.disableCinematic();
      this.autoPerfTier = 2;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.chunkManager.activeRadius = 1;
    } else {
      this.disableCinematic();
      this.autoPerfTier = 0;
      const maxDpr = window.innerWidth < 900 ? 1.0 : 1.25;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.chunkManager.activeRadius = 2;
    }
  }

  private disableCinematic() {
    const fx = this.postfx;
    if (!fx || !fx.enabled) return;
    fx.setEnabled(false);
    if (!this.renderer) return;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.map?.dispose();
    (this.sunLight.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
  }

  private updateDayNightCycle(delta: number) {
    // Naturally advance time slowly (1 real second = ~1.6 in-game minutes, ~15 mins for full day)
    this.timeOfDay = (this.timeOfDay + delta * (24 / 900)) % 24;
    this.dayNightAccum += delta;
    if (this.dayNightAccum < 0.25) return;
    this.dayNightAccum = 0;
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
    this.postfx?.updateSun(new THREE.Vector3(sunX, sunY, -25), isNight);

    this.wetTarget = isNight ? 1 : 0;
    const env = isNight ? this.nightEnvMap : this.dayEnvMap;
    if (env && this.scene.environment !== env) this.scene.environment = env;

    if (isNight) {
      this.scene.environmentIntensity = 0.9;
      this._bgColor.setHex(0x1e293b);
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

      if (this.playerCar.leftHeadlightSpot) this.playerCar.leftHeadlightSpot.intensity = 16;
      if (this.playerCar.rightHeadlightSpot) this.playerCar.rightHeadlightSpot.intensity = 16;
    } else if (isSunset || isSunrise) {
      this.scene.environmentIntensity = 0.45;
      this._bgColor.setHex(0xf97316);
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
      this.scene.environmentIntensity = 0.7;
      this._bgColor.setHex(0x38bdf8);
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

      if (this.playerCar.leftHeadlightSpot) this.playerCar.leftHeadlightSpot.intensity = 0.5;
      if (this.playerCar.rightHeadlightSpot) this.playerCar.rightHeadlightSpot.intensity = 0.5;
    }

    const timeMin = Math.floor(this.timeOfDay * 60);
    if (this.onTimeChange && (timeMin !== this.lastReportedTimeMin || isNight !== this.lastReportedNight)) {
      this.lastReportedTimeMin = timeMin;
      this.lastReportedNight = isNight;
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
    this.avatar.group.rotation.y = -Math.PI / 4;
    // Soft personal illumination light around avatar so walking on foot at night is never dark
    const avatarAura = new THREE.PointLight(0x38bdf8, 1.2, 14, 1.2);
    avatarAura.position.set(0, 1.5, 0);
    this.avatar.group.add(avatarAura);
    this.scene.add(this.avatar.group);

    // Park all 7 garage cars along the Scenic Avenue (x = 40 +/- 4.4 real lanes)
    const garage: { x: number; z: number; yaw: number }[] = [
      { x: 44.4, z: 145, yaw: 0 },
      { x: 44.4, z: 132, yaw: 0 },
      { x: 35.6, z: 132, yaw: Math.PI },
      { x: 35.6, z: 145, yaw: Math.PI },
      { x: 44.4, z: 119, yaw: 0 },
      { x: 35.6, z: 119, yaw: Math.PI },
      { x: 44.4, z: 106, yaw: 0 },
    ];
    this.cars = CAR_SPECS.map((spec, i) => {
      const slot = garage[i % garage.length];
      const car = new VoxelVehicle(spec.color, { enableSpotLights: i === 0 });
      car.maxSpeed = spec.maxSpeed;
      car.group.position.set(slot.x, 0, slot.z);
      car.group.rotation.order = 'YXZ';
      car.group.rotation.set(0, slot.yaw, 0);
      if (spec.hasPoliceLightbar) car.attachPoliceLightbar();
      this.scene.add(car.group);
      return { car, spec, parkedBody: null };
    });
    this.playerCar = this.cars[0].car;
    this.activeSpec = this.cars[0].spec;

    const ringGeo = new THREE.RingGeometry(2.4, 2.7, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide });
    this.carProximityRing = new THREE.Mesh(ringGeo, ringMat);
    this.carProximityRing.rotation.x = -Math.PI / 2;
    this.carProximityRing.position.set(44.4, 0.04, 145.0);
    this.carProximityRing.visible = false;
    this.scene.add(this.carProximityRing);

    // Initialize cinematic 3/4 title screen camera framing on very first frame
    const initialCamOffset = new THREE.Vector3(
      Math.sin(this.yaw) * this.cameraDistance * Math.cos(this.pitch),
      this.cameraHeight + Math.sin(this.pitch) * this.cameraDistance,
      Math.cos(this.yaw) * this.cameraDistance * Math.cos(this.pitch)
    );
    this.camera.position.copy(this.playerPosition).add(initialCamOffset);
    this._camTarget.copy(this.playerPosition).add(new THREE.Vector3(0, 1.3, 0));
    this.camera.lookAt(this._camTarget);
  }

  /**
   * Displays or clears an optional floating 3D nameplate above the player's avatar.
   */
  public setPlayerName(name: string) {
    if (!this.avatar) return;
    if (this.playerNameplate) {
      this.avatar.group.remove(this.playerNameplate);
      const mat = this.playerNameplate.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.playerNameplate = null;
    }

    const trimmed = name.trim();
    if (!trimmed) return;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(8, 8, 304, 56, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(trimmed.slice(0, 18), 160, 36);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.1, 0.48, 1);
    sprite.position.set(0, 2.25, 0);
    this.avatar.group.add(sprite);
    this.playerNameplate = sprite;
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
      { x: 0, z: 18.5, rotY: 0, label: '⬆ NORTH: WWE COLOSSEUM' },
      { x: -18.5, z: 0, rotY: Math.PI / 2, label: '⬅ WEST: CYBER ARCADE' },
      { x: 18.5, z: 0, rotY: -Math.PI / 2, label: '➡ EAST: CONNECT 4 ARENA' },
      { x: 0, z: -18.5, rotY: Math.PI, label: '⬇ SOUTH: CHESS & LEISURE' },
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

  /**
   * Builds the cinematic Grand Highway Welcome Billboard gantry framing the player spawn
   */
  private buildWelcomeBillboard() {
    const gantry = new THREE.Group();
    gantry.position.set(40, 0, 170.0); // spans the x=40 avenue just ahead of the spawn

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.85,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });

    // 1. Dual Gantry Columns
    const colGeo = new THREE.BoxGeometry(0.7, 7.4, 0.7);
    const leftCol = new THREE.Mesh(colGeo, metalMat);
    leftCol.position.set(-8.5, 3.7, 0);
    leftCol.castShadow = true;

    const rightCol = new THREE.Mesh(colGeo, metalMat);
    rightCol.position.set(8.5, 3.7, 0);
    rightCol.castShadow = true;
    gantry.add(leftCol, rightCol);

    // Concrete Footing Pedestals
    const padGeo = new THREE.BoxGeometry(1.4, 0.6, 1.4);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    const leftPad = new THREE.Mesh(padGeo, padMat);
    leftPad.position.set(-8.5, 0.3, 0);
    const rightPad = new THREE.Mesh(padGeo, padMat);
    rightPad.position.set(8.5, 0.3, 0);
    gantry.add(leftPad, rightPad);

    // Overhead Steel Truss Beam
    const beamGeo = new THREE.BoxGeometry(18.2, 0.8, 0.9);
    const beam = new THREE.Mesh(beamGeo, metalMat);
    beam.position.set(0, 6.8, 0);
    gantry.add(beam);

    // Neon Light Strips
    const neonGeo = new THREE.BoxGeometry(18.0, 0.08, 0.08);
    const neonTop = new THREE.Mesh(neonGeo, accentMat);
    neonTop.position.set(0, 7.25, -0.46);
    const neonBottom = new THREE.Mesh(neonGeo, accentMat);
    neonBottom.position.set(0, 6.35, -0.46);
    gantry.add(neonTop, neonBottom);

    // 2. High-Resolution Welcome Billboard Canvas Texture
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Dark cyber-metallic gradient background
      const bgGrad = ctx.createLinearGradient(0, 0, 1024, 420);
      bgGrad.addColorStop(0, '#060b14');
      bgGrad.addColorStop(0.5, '#0f172a');
      bgGrad.addColorStop(1, '#060b14');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1024, 420);

      // Glowing Neon Cyan Border
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 10;
      ctx.strokeRect(16, 16, 992, 388);

      // Inner Gold Accent Trim
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, 968, 364);

      // Decorative Corner Brackets
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(10, 10, 52, 10);
      ctx.fillRect(10, 10, 10, 52);
      ctx.fillRect(962, 10, 52, 10);
      ctx.fillRect(1004, 10, 10, 52);
      ctx.fillRect(10, 400, 52, 10);
      ctx.fillRect(10, 358, 10, 52);
      ctx.fillRect(962, 400, 52, 10);
      ctx.fillRect(1004, 358, 10, 52);

      // Top Tagline
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✦   IRAYA 3D OPEN WORLD   ✦', 512, 78);

      // Giant Glowing Center Title
      const textGrad = ctx.createLinearGradient(0, 100, 0, 185);
      textGrad.addColorStop(0, '#ffffff');
      textGrad.addColorStop(0.4, '#fef08a');
      textGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = textGrad;
      ctx.font = '900 62px sans-serif';
      ctx.shadowColor = 'rgba(245, 158, 11, 0.8)';
      ctx.shadowBlur = 24;
      ctx.fillText('WELCOME TO IRAYA 3D', 512, 175);
      ctx.shadowBlur = 0;

      // Subtitle
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 25px sans-serif';
      ctx.fillText('SCENIC HIGHWAYS  •  DRIFT RACING  •  ARCADE METAVERSE', 512, 242);

      // Lower Interaction Badge
      ctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
      ctx.beginPath();
      ctx.roundRect(110, 286, 804, 76, 20);
      ctx.fill();
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('[F] ENTER & DRIVE SPORTS CAR    •    [W A S D] EXPLORE', 512, 335);
    }

    const billboardTex = new THREE.CanvasTexture(canvas);
    billboardTex.anisotropy = 8;
    const boardMat = new THREE.MeshBasicMaterial({ map: billboardTex });
    const boardGeo = new THREE.PlaneGeometry(13.8, 5.2);

    // Front billboard facing South (seen from initial spawn looking North)
    const boardFront = new THREE.Mesh(boardGeo, boardMat);
    boardFront.position.set(0, 4.2, -0.46);
    gantry.add(boardFront);

    // Downward spotlights
    const gantrySpot1 = new THREE.SpotLight(0x00f0ff, 3.5, 24, Math.PI / 4, 0.4);
    gantrySpot1.position.set(-4.5, 6.4, 0);
    const target1 = new THREE.Object3D();
    target1.position.set(-4.5, 0, -8);
    gantry.add(gantrySpot1, target1);
    gantrySpot1.target = target1;

    const gantrySpot2 = new THREE.SpotLight(0xf59e0b, 3.5, 24, Math.PI / 4, 0.4);
    gantrySpot2.position.set(4.5, 6.4, 0);
    const target2 = new THREE.Object3D();
    target2.position.set(4.5, 0, -8);
    gantry.add(gantrySpot2, target2);
    gantrySpot2.target = target2;

    this.scene.add(gantry);
  }

  private buildCityLandmarks() {
    for (const def of CITY_LANDMARKS) {
      this.scene.add(buildLandmarkMesh(def));
    }
  }

  private buildGameBuildings() {
    this.stationObjects = [];

    this.stations.forEach((st) => {
      const group = new THREE.Group();
      group.position.copy(st.position);

      if (st.id === 'wwe-fighters') {
        // --- 1. WWE WRESTLECOLOSSEUM (Grand Roman-Cyber Arena) ---
        // Tiered Sandstone/Limestone Outer Colosseum Wall (Off-white / cream marble)
        const arenaWallMat = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.65,
          metalness: 0.15,
        });
        const stadium = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 10.8, 5.2, 36), arenaWallMat);
        stadium.position.y = 2.6;
        stadium.castShadow = true;
        stadium.receiveShadow = true;
        group.add(stadium);

        // Dark Granite Lower Foundation Base
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.5, 0.8, 36), baseMat);
        base.position.y = 0.4;
        base.receiveShadow = true;
        group.add(base);

        // Gold Championship Upper Cornice Ring
        const goldMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.25,
          metalness: 0.9,
          emissive: 0xd97706,
          emissiveIntensity: 0.4,
        });
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 0.45, 36), goldMat);
        crown.position.y = 5.3;
        group.add(crown);

        // Grand Crimson Illuminated Entrance Portal Arch
        const portal = new THREE.Mesh(
          new THREE.BoxGeometry(5.2, 4.4, 2.4),
          new THREE.MeshStandardMaterial({
            color: 0xf43f5e,
            emissive: 0xbe123c,
            emissiveIntensity: 0.85,
            roughness: 0.2,
          })
        );
        portal.position.set(0, 2.2, 9.6);
        group.add(portal);

        // Glowing red neon entrance ring on ground
        const entryRingGeo = new THREE.RingGeometry(2.4, 3.0, 36);
        const entryRingMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide });
        const entryRing = new THREE.Mesh(entryRingGeo, entryRingMat);
        entryRing.rotation.x = -Math.PI / 2;
        entryRing.position.set(0, 0.05, 9.6);
        group.add(entryRing);

        // Dramatic Arena Sky Searchlights
        const spot1 = new THREE.SpotLight(0xf43f5e, 5.5, 45, Math.PI / 4, 0.3);
        spot1.position.set(-5, 14, 0);
        group.add(spot1);
        const spot2 = new THREE.SpotLight(0xf59e0b, 5.5, 45, Math.PI / 4, 0.3);
        spot2.position.set(5, 14, 0);
        group.add(spot2);
      } else {
        // --- 2. ARCHITECTURAL ARCADE & LEISURE PAVILIONS ---
        // Clean Modern Facade (Off-white / soft light architectural stone - NO PITCH BLACK CUBES)
        const wallMat = new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.6,
          metalness: 0.1,
        });
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(8.6, 7.2, 8.6), wallMat);
        bldg.position.y = 3.6;
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        group.add(bldg);

        // Dark Granite Lower Plinth Foundation
        const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.8, 9.2), plinthMat);
        plinth.position.y = 0.4;
        group.add(plinth);

        // Large Panoramic Tinted Glass Storefront Window with Interior Warm Illumination
        const glassMat = new THREE.MeshStandardMaterial({
          color: st.color,
          roughness: 0.1,
          metalness: 0.85,
          transparent: true,
          opacity: 0.65,
        });
        const glass = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 0.3), glassMat);
        glass.position.set(0, 2.6, 4.35);
        group.add(glass);

        // Cantilevered Architectural Roof Canopy with Color-Coded Neon Trim
        const canopyMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.3,
          metalness: 0.7,
        });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.6, 9.4), canopyMat);
        canopy.position.y = 7.3;
        group.add(canopy);

        // Neon Roof Trim glowing in Station Theme Color
        const neonTrimMat = new THREE.MeshBasicMaterial({ color: st.color });
        const neonTrim = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 9.6), neonTrimMat);
        neonTrim.position.y = 7.62;
        group.add(neonTrim);

        // Decorative Entrance Canopy Porch
        const porch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 2.0), canopyMat);
        porch.position.set(0, 4.8, 5.2);
        const porchNeon = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.08, 0.08), neonTrimMat);
        porchNeon.position.set(0, 4.95, 6.2);
        group.add(porch, porchNeon);

        // Glowing Station Entrance Ring on Ground
        const ringGeo = new THREE.RingGeometry(2.0, 2.5, 32);
        const ringMat = new THREE.MeshBasicMaterial({ color: st.color, side: THREE.DoubleSide });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.set(0, 0.05, 5.2);
        group.add(ringMesh);

        // Warm Interior Storefront Glow Light
        const interiorLight = new THREE.PointLight(st.color, 2.0, 10);
        interiorLight.position.set(0, 3.2, 3.0);
        group.add(interiorLight);

        const roofProp = this.buildStationRoofProp(st.id, st.color);
        if (roofProp) {
          roofProp.position.set(0, 7.75, 0);
          group.add(roofProp);
        }
      }

      // 3. Station Overhead Billboard Sign with Clear Playable Badge
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 192;
      const ctx = canvas.getContext('2d')!;

      // Background card with glassmorphism gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 384, 192);
      bgGrad.addColorStop(0, '#090d16');
      bgGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.roundRect(8, 8, 368, 176, 24);
      ctx.fill();

      // Border matching station status / theme
      ctx.strokeStyle = st.status === 'Playable' ? '#00f0ff' : '#64748b';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Station Category Tag
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.category.toUpperCase(), 192, 45);

      // Station Title
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 24px sans-serif';
      ctx.fillText(st.title, 192, 85);

      // Playable Status Pill Badge
      if (st.status === 'Playable') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
        ctx.beginPath();
        ctx.roundRect(92, 114, 200, 44, 22);
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText('● PLAY NOW', 192, 142);
      } else {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.15)';
        ctx.beginPath();
        ctx.roundRect(82, 114, 220, 44, 22);
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(st.status.toUpperCase(), 192, 142);
      }

      const billboardTex = new THREE.CanvasTexture(canvas);
      billboardTex.anisotropy = 4;
      const billboard = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 2.2),
        new THREE.MeshBasicMaterial({ map: billboardTex, transparent: true })
      );
      if (st.id === 'wwe-fighters') {
        billboard.position.set(0, 5.2, 10.6); // Position directly over entrance arch!
      } else {
        billboard.position.set(0, 6.8, 5.4);
      }
      billboard.name = 'billboard';
      group.add(billboard);
      this.stationBillboards.push(billboard);

      this.scene.add(group);
      this.stationObjects.push(group);
    });
  }

  private buildStationRoofProp(id: GameId, accentColor: number): THREE.Group | null {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.4 });
    const accent = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.45, roughness: 0.25 });
    const red = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.7 });

    if (id === 'tictactoe-3d') {
      const spin = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.45), accent);
      b1.rotation.z = Math.PI / 4;
      const b2 = b1.clone();
      b2.rotation.z = -Math.PI / 4;
      b1.position.set(-1.3, 1.5, 0);
      b2.position.set(-1.3, 1.5, 0);
      const oRing = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.28, 12, 28), gold);
      oRing.position.set(1.4, 1.5, 0);
      spin.add(b1, b2, oRing);
      g.add(spin);
      this.rooftopSpinners.push(spin);
      return g;
    }
    if (id === 'connect4-3d') {
      const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 0.45), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 }));
      board.position.y = 1.5;
      g.add(board);
      for (let i = 0; i < 6; i++) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.55, 16), i % 2 === 0 ? gold : red);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(-1.3 + (i % 3) * 1.3, 1.0 + Math.floor(i / 3) * 1.1, 0);
        g.add(disc);
      }
      return g;
    }
    if (id === 'chess-3d') {
      const crown = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.15, 2.8, 16), gold);
      body.position.y = 1.4;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.35), white);
      crossV.position.y = 3.2;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.35), white);
      crossH.position.y = 3.35;
      crown.add(body, crossV, crossH);
      g.add(crown);
      this.rooftopSpinners.push(crown);
      return g;
    }
    if (id === 'tower-stacker') {
      for (let i = 0; i < 5; i++) {
        const w = 3.6 - i * 0.55;
        const c = new THREE.Color().setHSL((i * 55) / 360, 0.85, 0.55);
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, w), new THREE.MeshStandardMaterial({ color: c, roughness: 0.25 }));
        box.position.set((i % 2 === 0 ? 1 : -1) * 0.15 * i, 0.3 + i * 0.55, 0);
        g.add(box);
      }
      return g;
    }
    if (id === 'air-hockey') {
      const puck = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.45, 28), accent);
      puck.position.y = 0.4;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.22, 10, 28, Math.PI), white);
      arch.position.y = 0.2;
      g.add(puck, arch);
      return g;
    }
    if (id === 'bowling') {
      const pinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 2.8, 16), white);
      pinBody.position.set(-0.9, 1.4, 0);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.32, 16), red);
      collar.position.set(-0.9, 2.1, 0);
      const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), white);
      pinHead.position.set(-0.9, 2.95, 0);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 20), accent);
      ball.position.set(1.2, 1.15, 0);
      g.add(pinBody, collar, pinHead, ball);
      return g;
    }
    if (id === 'pool-8ball') {
      const eightBall = new THREE.Mesh(new THREE.SphereGeometry(1.65, 24, 24), dark);
      eightBall.position.y = 1.65;
      const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 20), white);
      patch.rotation.x = Math.PI / 2;
      patch.position.set(0, 1.65, 1.6);
      g.add(eightBall, patch);
      return g;
    }
    if (id === 'darts-501') {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.3, 28), dark);
      disc.rotation.x = Math.PI / 2;
      disc.position.y = 2.0;
      const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.34, 20), red);
      bull.rotation.x = Math.PI / 2;
      bull.position.y = 2.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.14, 10, 28), accent);
      ring.position.set(0, 2.0, 0.16);
      g.add(disc, bull, ring);
      return g;
    }
    if (id === 'mini-golf') {
      const turf = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 3.8), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
      turf.position.y = 0.15;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.6, 12), red);
      tower.position.set(0, 1.4, -0.4);
      const blades = new THREE.Group();
      blades.position.set(0, 2.2, 0.65);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 0.08), white);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.08), white);
      blades.add(bladeA, bladeB);
      this.rooftopSpinners.push(blades);
      g.add(turf, tower, blades);
      return g;
    }
    if (id === 'table-tennis') {
      const paddle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.22, 24), red);
      paddle.rotation.x = Math.PI / 2;
      paddle.rotation.z = 0.3;
      paddle.position.set(-0.4, 1.8, 0);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), gold);
      ball.position.set(1.5, 2.3, 0);
      g.add(paddle, ball);
      return g;
    }
    return null;
  }

  /** Gives a parked car a static collider matching its pose so nobody walks through it */
  private parkCar(entry: { car: VoxelVehicle; spec: CarSpec; parkedBody: RAPIER.RigidBody | null }) {
    const physics = PhysicsWorld.getInstance();
    if (!physics.isReady) return;
    if (entry.parkedBody) physics.removeRigidBody(entry.parkedBody);
    const [hx, hy, hz] = entry.spec.halfExtents;
    const g = entry.car.group;
    entry.parkedBody = physics.createStaticBox(g.position.x, hy, g.position.z, hx * 2, hy * 2, hz * 2, g.rotation.y);
  }

  private unparkCar(entry: { parkedBody: RAPIER.RigidBody | null }) {
    if (entry.parkedBody) {
      PhysicsWorld.getInstance().removeRigidBody(entry.parkedBody);
      entry.parkedBody = null;
    }
  }

  /** Nearest parked/player car within reach of the on-foot player */
  public findNearestCar(maxRange: number = this.carEnterRange) {
    let best: (typeof this.cars)[number] | null = null;
    let bestDist = maxRange;
    for (const entry of this.cars) {
      const d = this.playerPosition.distanceTo(entry.car.group.position);
      if (d < bestDist) {
        bestDist = d;
        best = entry;
      }
    }
    return best;
  }

  /** Nearest live AI traffic car on the road within hijack reach */
  public findNearestTrafficCar(maxRange: number = this.trafficHijackRange): TrafficVehicle | null {
    if (!this.trafficManager) return null;
    let best: TrafficVehicle | null = null;
    let bestDist = maxRange;
    for (const tv of this.trafficManager.vehicles) {
      if (tv.isDespawned || tv.isBeingHijacked) continue;
      const d = this.playerPosition.distanceTo(tv.group.position);
      if (d < bestDist) {
        bestDist = d;
        best = tv;
      }
    }
    return best;
  }

  public setMobileSprint(active: boolean) {
    this.mobileSprinting = active;
  }

  public getMapYaw(): number {
    if (this.isDriving && this.playerCar) {
      return this.playerCar.group.rotation.y - Math.PI;
    }
    return this.yaw;
  }

  public toggleDriveMode() {
    if (this.hijackAnim) return;

    if (this.isDriving) {
      this.isDriving = false;
      this.isAutodrive = false;
      this.activeAutodriveLane = null;
      this.autodriveTarget = null;
      this.autodriveTargetLabel = null;
      soundEngine.stopCarEngine();
      soundEngine.setTireScreech(false);
      this.avatar.setSittingPose(false);
      this.scene.add(this.avatar.group);

      // Rotate vehicle exit offset by vehicle yaw and pick a spot free of house/wall colliders
      const carYaw = this.playerCar.group.rotation.y;
      const physics = PhysicsWorld.getInstance();
      const candidateOffsets = [
        new THREE.Vector3(-2.4, 0, 0),
        new THREE.Vector3(2.4, 0, 0),
        new THREE.Vector3(0, 0, -3.2),
        new THREE.Vector3(0, 0, 3.2),
        new THREE.Vector3(-3.8, 0, 0),
      ];
      let exitPos = this.playerCar.group.position.clone().add(
        candidateOffsets[0].clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, carYaw)
      );
      for (const offset of candidateOffsets) {
        const candidate = this.playerCar.group.position.clone().add(
          offset.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, carYaw)
        );
        if (physics.isSpaceClearForPlayer(candidate.x, 0, candidate.z, 0.55)) {
          exitPos = candidate;
          break;
        }
      }
      exitPos.y = 0; // Snap cleanly to ground surface

      // Car becomes a solid parked object again at the exact pose it stopped in
      this.playerCar.group.rotation.x = 0;
      this.playerCar.group.rotation.z = 0;
      this.vehiclePhysics?.setActive(false);
      const entry = this.cars.find((c) => c.car === this.playerCar);
      if (entry) this.parkCar(entry);

      this.playerPosition.copy(exitPos);
      this.avatar.group.position.copy(this.playerPosition);
      this.yaw = carYaw + Math.PI;
      this.avatar.group.rotation.set(0, carYaw, 0);
      this.avatar.group.visible = true;

      // Clear input states to prevent sticky movement or drift upon dismounting
      this.keys.forward = false;
      this.keys.backward = false;
      this.keys.left = false;
      this.keys.right = false;
      this.keys.jump = false;
      this.keys.handbrake = false;
      this.virtualJoystick.x = 0;
      this.virtualJoystick.y = 0;

      if (this.playerPhysics) {
        this.playerPhysics.setPosition(exitPos.x, 0, exitPos.z);
        this.playerPhysics.isGrounded = true;
      }

      if (this.onDrivingChange) this.onDrivingChange(false);
      this.checkProximity();
    } else {
      const parkedTarget = this.findNearestCar();
      const trafficTarget = this.findNearestTrafficCar();

      // Choose whichever car is closer (parked garage car or running road traffic car)
      const parkedDist = parkedTarget
        ? this.playerPosition.distanceTo(parkedTarget.car.group.position)
        : Infinity;
      const trafficDist = trafficTarget
        ? this.playerPosition.distanceTo(trafficTarget.group.position)
        : Infinity;

      if (trafficTarget && trafficDist < parkedDist) {
        this.startTrafficHijack(trafficTarget);
        return;
      }

      if (!parkedTarget) {
        soundEngine.playThud(0.05, 220);
        this.onHintMessage?.('Walk right next to a car to drive or hijack [F]');
        return;
      }

      this.enterVehicle(parkedTarget);
    }
  }

  private enterVehicle(target: { car: VoxelVehicle; spec: CarSpec; parkedBody: RAPIER.RigidBody | null }) {
    target.car.setDoorOpen(0);
    this.playerCar = target.car;
    this.activeSpec = target.spec;
    this.nearTrafficCar = null;
    this.isNearTrafficCar = false;
    this.isDriving = true;
    this.nearCarName = '';
    if (this.isNearCar) {
      this.isNearCar = false;
      if (this.onCarProximityChange) this.onCarProximityChange(false, '', false);
    }

    soundEngine.startCarEngine();
    this.avatar.setSittingPose(true);
    this.avatar.group.rotation.set(0, 0, 0);
    this.avatar.group.position.set(0, 0.28, -0.15);
    this.playerCar.group.add(this.avatar.group);

    this.unparkCar(target);
    if (this.vehiclePhysics) {
      const carPos = this.playerCar.group.position;
      this.vehiclePhysics.applySpec(target.spec);
      this.vehiclePhysics.setActive(true);
      this.vehiclePhysics.setPosition(carPos.x, carPos.y, carPos.z, this.playerCar.group.rotation.y);
    }
    this.playerCar.maxSpeed = target.spec.maxSpeed;

    if (this.onDrivingChange) this.onDrivingChange(true);
  }

  /**
   * Hijacks any live traffic car on the road: stops it, pulls the NPC driver out onto
   * the street to flee, and animates the player hopping into the driver's seat.
   */
  private startTrafficHijack(tv: TrafficVehicle) {
    tv.isBeingHijacked = true;
    tv.speed = 0;

    const carPos = tv.group.position.clone();
    const carYaw = tv.group.rotation.y;
    const spec = tv.spec;

    // 1. Convert the traffic vehicle into a drivable VoxelVehicle without SpotLights or unused procedural geometry
    const newCar = new VoxelVehicle(spec.color, { enableSpotLights: false, skipProcedural: true });
    newCar.maxSpeed = spec.maxSpeed;
    newCar.group.position.copy(carPos);
    newCar.group.rotation.order = 'YXZ';
    newCar.group.rotation.set(0, carYaw, 0);

    const loader = AssetLoader.getInstance();
    if (spec.id === 'roadster') {
      const glb = loader.cloneModel(ASSET_KEYS.SEDAN_SPORTS);
      if (glb) newCar.setCustomModel(glb, 4.4, ASSET_KEYS.SEDAN_SPORTS);
    } else if (spec.modelKey) {
      const glb = loader.cloneModel(spec.modelKey);
      if (glb) newCar.setCustomModel(glb, spec.modelLength ?? 4.5, spec.modelKey);
    }
    this.scene.add(newCar.group);

    const entry = { car: newCar, spec, parkedBody: null, isHijacked: true };
    this.cars.push(entry);
    this.pruneAbandonedHijackedCars();

    // 2. Eject the city driver out of the driver-side door onto the road/sidewalk
    const driverAvatar = tv.detachDriver();
    tv.dispose();
    if (this.trafficManager) {
      this.trafficManager.vehicles = this.trafficManager.vehicles.filter((v) => v !== tv);
    }

    if (driverAvatar && this.npcManager) {
      const driverDoorPos = new THREE.Vector3(-1.4, 0, 0)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, carYaw)
        .add(carPos);
      driverDoorPos.y = 0;
      this.npcManager.spawnEjectedDriver(driverAvatar, driverDoorPos, carYaw);
    }

    soundEngine.playThud(0.32, 115);

    // 3. Animate player running/hopping into the driver seat
    this.nearTrafficCar = null;
    this.isNearTrafficCar = false;
    this.isNearCar = false;
    this.nearCarName = '';
    if (this.onCarProximityChange) this.onCarProximityChange(false, '', false);

    this.hijackAnim = {
      t: 0,
      duration: 0.48,
      startPos: this.playerPosition.clone(),
      targetEntry: entry,
    };
  }

  /**
   * High-level goal: hijack the nearest moving traffic car (or enter nearest parked car).
   */
  public hijackNearestCarGoal(maxRange: number = 45): { ok: boolean; message: string; carName?: string } {
    if (this.hijackAnim) return { ok: false, message: 'Already boarding a vehicle' };
    if (this.isDriving) return { ok: true, message: `Already driving ${this.activeSpec.name}`, carName: this.activeSpec.name };

    const trafficTarget = this.findNearestTrafficCar(maxRange);
    if (trafficTarget) {
      const dist = this.playerPosition.distanceTo(trafficTarget.group.position);
      if (dist > this.trafficHijackRange - 1.0) {
        const approachPos = new THREE.Vector3(-2.0, 0, 0)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, trafficTarget.group.rotation.y)
          .add(trafficTarget.group.position);
        approachPos.y = 0;
        this.playerPosition.copy(approachPos);
        this.avatar.group.position.copy(approachPos);
        this.playerPhysics?.setPosition(approachPos.x, 0, approachPos.z);
      }
      this.startTrafficHijack(trafficTarget);
      return { ok: true, message: `Hijacking moving ${trafficTarget.spec.name}`, carName: trafficTarget.spec.name };
    }

    const parked = this.findNearestCar(maxRange);
    if (parked) {
      this.enterVehicle(parked);
      return { ok: true, message: `Entered ${parked.spec.name}`, carName: parked.spec.name };
    }

    return { ok: false, message: `No traffic or parked vehicle within ${maxRange}m` };
  }

  /**
   * High-level goal: drive autonomously to a Gaming Hub or world (x, z) target.
   * Automatically boards the nearest vehicle (or recalls the starter Roadster) if on foot.
   */
  public driveToGoal(opts: { stationId?: GameId; x?: number; z?: number }): { ok: boolean; message: string; targetLabel: string } {
    let dest: THREE.Vector3 | null = null;
    let label = 'Destination';

    if (opts.stationId) {
      const st = this.stations.find((s) => s.id === opts.stationId);
      if (!st) return { ok: false, message: `Unknown stationId: ${opts.stationId}`, targetLabel: label };
      dest = (st.entrancePosition ?? st.position).clone();
      label = st.title;
    } else if (typeof opts.x === 'number' && typeof opts.z === 'number') {
      dest = new THREE.Vector3(opts.x, 0, opts.z);
      label = `(${Math.round(opts.x)}, ${Math.round(opts.z)})`;
    } else {
      return { ok: false, message: 'Provide stationId or x & z', targetLabel: label };
    }

    if (!this.isDriving) {
      const parked = this.findNearestCar(35);
      const traffic = this.findNearestTrafficCar(35);
      if (traffic && (!parked || this.playerPosition.distanceTo(traffic.group.position) < this.playerPosition.distanceTo(parked.car.group.position))) {
        this.hijackNearestCarGoal(35);
      } else if (parked) {
        this.enterVehicle(parked);
      } else if (this.cars[0]) {
        const entry = this.cars[0];
        this.unparkCar(entry);
        entry.car.group.position.set(this.playerPosition.x + 2.5, 0, this.playerPosition.z);
        entry.car.group.rotation.set(0, Math.atan2(dest.x - this.playerPosition.x, dest.z - this.playerPosition.z), 0);
        this.enterVehicle(entry);
      }
    }

    this.autodriveTarget = dest;
    this.autodriveTargetLabel = label;
    this.activeAutodriveLane = null;
    this.isAutodrive = true;
    soundEngine.playPlace('O');
    return { ok: true, message: `Autopilot engaged -> ${label}`, targetLabel: label };
  }

  public clearAutodriveGoal() {
    this.autodriveTarget = null;
    this.autodriveTargetLabel = null;
    this.activeAutodriveLane = null;
    this.isAutodrive = false;
  }

  /** Lets the player throw a kick/punch against any nearby on-foot AI Rival or local dummy citizen */
  public triggerPlayerSpar(kind: 'punch' | 'kick' = 'kick'): { hit: boolean; rivalName?: string; ko?: boolean; label?: string } {
    if (this.isDriving || this.hijackAnim) return { hit: false };
    this.avatar.play(kind === 'kick' ? 'kick' : 'cross', 1.2);
    if (kind === 'kick') soundEngine.playTehelkaKick();
    else soundEngine.playPunchWhoosh();

    const rivalRes = this.rivalManager
      ? this.rivalManager.playerStrikeNearestRival(this.playerPosition, this.yaw)
      : { hit: false };
    if (rivalRes.hit) return rivalRes;

    if (this.npcManager) {
      const dummyRes = this.npcManager.hitNearestDummy(this.playerPosition, this.yaw, kind);
      if (dummyRes.hit) {
        if (typeof dummyRes.dx === 'number' && typeof dummyRes.dz === 'number') {
          this.avatar.group.rotation.y = Math.atan2(dummyRes.dx, dummyRes.dz);
        }
        if (kind === 'kick') soundEngine.playKickHit();
        else soundEngine.playPunchHit();
        if (dummyRes.reaction) this.onHintMessage?.(dummyRes.reaction);
        return { hit: true, label: dummyRes.label };
      }
    }

    return { hit: false };
  }

  /** Applies custom metallic paint & matching neon underglow to the active car */
  public customizePlayerCarPaint(tintColor: number): boolean {
    if (!this.playerCar) return false;
    this.playerCar.applyAccentTint(tintColor);
    soundEngine.playPlace('O');
    this.onHintMessage?.('🎨 Custom paint & neon underglow applied!');
    return true;
  }

  /** Swaps the player directly into any of the 7 preloaded garage vehicles (zero mesh churn) */
  public swapPlayerCarSpec(specId: string): boolean {
    const targetEntry = this.cars.find((c) => c.spec.id === specId);
    if (!targetEntry) return false;

    const currentEntry = this.cars.find((c) => c.car === this.playerCar);
    if (this.isDriving && currentEntry === targetEntry) {
      this.onHintMessage?.(`🚗 Already driving ${targetEntry.spec.name}`);
      return true;
    }

    const garageBayPos = new THREE.Vector3(215.5, 0, 108);
    const garageBayYaw = -Math.PI / 2;
    const spawnPos = this.isDriving ? this.playerCar.group.position.clone() : garageBayPos;
    const spawnYaw = this.isDriving ? this.playerCar.group.rotation.y : garageBayYaw;

    // Preserve any existing parked slot cleanly if swapping from another parked car
    const oldTargetPos = targetEntry.car.group.position.clone();
    const oldTargetYaw = targetEntry.car.group.rotation.y;

    this.unparkCar(targetEntry);
    if (this.isDriving && currentEntry && currentEntry !== targetEntry) {
      this.scene.add(this.avatar.group);
      this.vehiclePhysics?.setActive(false);
      currentEntry.car.group.position.copy(oldTargetPos);
      currentEntry.car.group.rotation.set(0, oldTargetYaw, 0);
      this.parkCar(currentEntry);
    }

    targetEntry.car.group.position.copy(spawnPos);
    targetEntry.car.group.rotation.set(0, spawnYaw, 0);
    this.enterVehicle(targetEntry);
    soundEngine.playWin();
    this.onHintMessage?.(`🏎️ Swapped to ${targetEntry.spec.name}!`);
    return true;
  }

  /** Returns lightweight civic landmark metadata for HUD/MCP telemetry without importing Three.js into shell bundles. */
  public getLandmarkSummary() {
    return CITY_LANDMARKS.map((lm) => ({
      id: lm.id,
      name: lm.shortLabel,
      category: lm.category,
      x: lm.x,
      z: lm.z,
    }));
  }

  /** Triggers an interactive service at the given (or nearest) civic landmark or NPC */
  public triggerLandmarkService(landmarkId?: string): { ok: boolean; message: string } {
    const id =
      landmarkId ??
      this.currentNearbyLandmark?.id ??
      this.npcManager?.currentNearbyNpc?.actionLandmarkId;
    if (!id) return { ok: false, message: 'No landmark service nearby' };

    if (id === 'auto-garage') {
      soundEngine.playPlace('O');
      if (this.onOpenGarageModal) {
        this.onOpenGarageModal();
        return { ok: true, message: 'Opened Turbo Customs Garage' };
      }
      return { ok: false, message: 'Garage UI unavailable' };
    }

    if (id === 'fuel-station') {
      if (this.vehiclePhysics) {
        this.vehiclePhysics.refillNitro(500);
      }
      soundEngine.playWin();
      const msg = '⚡ HyperCharge EV: Nitro 100% Refilled (+500 Drift Pts)!';
      this.onHintMessage?.(msg);
      return { ok: true, message: msg };
    }

    if (id === 'city-hospital' || id === 'medcare-pharmacy') {
      const targetHp = id === 'city-hospital' ? 100 : Math.min(100, this.playerHealth + 50);
      this.playerHealth = targetHp;
      soundEngine.playWin();
      const msg =
        id === 'city-hospital'
          ? '🏥 Treated at IRAYA Hospital — 100/100 HP!'
          : `💊 MedCare Pharmacy Restored HP (${targetHp}/100)!`;
      this.onHintMessage?.(msg);
      return { ok: true, message: msg };
    }

    if (id === 'metro-cafe' || id === 'spice-diner') {
      this.playerHealth = Math.min(100, this.playerHealth + 35);
      if (id === 'metro-cafe') {
        this.staminaBoostTimer = 20.0;
      }
      soundEngine.playWin();
      const msg =
        id === 'metro-cafe'
          ? '☕ Espresso Boost Active (20s) — +25% Sprint & +35 HP!'
          : `🍽️ Refueled at Spice Garden Diner (${this.playerHealth}/100 HP)!`;
      this.onHintMessage?.(msg);
      return { ok: true, message: msg };
    }

    const MISSION_BY_LANDMARK: Record<string, string> = {
      'freshmart-shop': 'mission-freshmart',
      'national-bank': 'mission-bank',
      'police-hq': 'mission-police',
      'fire-station': 'mission-fire',
    };
    if (MISSION_BY_LANDMARK[id]) {
      const mRes = this.startCityMission(MISSION_BY_LANDMARK[id]);
      return { ok: mRes.ok, message: mRes.message };
    }

    return { ok: false, message: 'No service available at this building' };
  }

  /** Called when an AI Rival hits the on-foot player */
  public applyRivalHitToPlayer = (damage: number, knockDir: THREE.Vector3, kind: 'punch' | 'kick') => {
    this.playerHealth = Math.max(0, this.playerHealth - damage);
    this.avatar.play(kind === 'kick' ? 'hit_heavy' : 'hit', 1);
    if (kind === 'kick') soundEngine.playKickHit();
    else soundEngine.playPunchHit();
    if (!this.isDriving) {
      const push = kind === 'kick' ? 1.8 : 1.0;
      this.playerPosition.addScaledVector(knockDir, push);
      this.playerPosition.y = 0;
      this.avatar.group.position.copy(this.playerPosition);
      this.playerPhysics?.setPosition(this.playerPosition.x, 0, this.playerPosition.z);
    }
    if (this.playerHealth <= 0) {
      setTimeout(() => {
        this.playerHealth = 100;
      }, 3000);
    }
  };

  /**
   * Keeps Rapier physics lean by capping hijacked road cars to the 4 most recent
   * and removing un-driven hijacked cars once they fall > 150m behind the player.
   */
  private pruneAbandonedHijackedCars() {
    const activePos = this.isDriving ? this.playerCar.group.position : this.playerPosition;
    const hijacked = this.cars.filter((c) => c.isHijacked && c.car !== this.playerCar);

    for (const c of hijacked) {
      const dist = c.car.group.position.distanceTo(activePos);
      const overCap = this.cars.filter((x) => x.isHijacked).length > 4;
      if (dist > 150 || overCap) {
        this.unparkCar(c);
        this.scene.remove(c.car.group);
        this.cars = this.cars.filter((x) => x !== c);
      }
    }
  }

  private setupEventListeners() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);

    if (this.container) {
      this.container.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerUp);
    }
  }

  private onBlur = () => {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.jump = false;
    this.keys.handbrake = false;
    this.isSprinting = false;
    this.isPointerDown = false;
    this.activeCameraPointerId = null;
  };

  public setInputPaused(paused: boolean) {
    this.inputPaused = paused;
    if (paused) {
      this.onBlur();
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      this.inputPaused ||
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target?.isContentEditable
    ) {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }
    const key = e.key?.toLowerCase() ?? '';
    if (e.code === 'KeyF' || key === 'f') {
      if (e.repeat) return;
      this.toggleDriveMode();
      return;
    }
    if (e.code === 'KeyT' || key === 't') {
      if (e.repeat) return;
      this.toggleDayNight();
      return;
    }
    if ((e.code === 'KeyC' || key === 'c') && this.isDriving) {
      if (e.repeat) return;
      this.isAutodrive = !this.isAutodrive;
      if (!this.isAutodrive) {
        this.activeAutodriveLane = null;
        this.autodriveTarget = null;
        this.autodriveTargetLabel = null;
      }
      soundEngine.playPlace(this.isAutodrive ? 'O' : 'X');
      return;
    }
    if (e.code === 'Tab') {
      if (e.repeat) return;
      const spec = this.rivalManager?.getSpectatedCameraTarget();
      if (spec) {
        e.preventDefault();
        this.rivalManager.setSpectateTarget('player');
        return;
      } else if (this.rivalManager?.rivals.size > 0) {
        e.preventDefault();
        this.rivalManager.setSpectateTarget('rival');
        return;
      }
    }
    if ((e.code === 'KeyK' || e.code === 'KeyJ') && !this.isDriving) {
      if (e.repeat) return;
      this.triggerPlayerSpar(e.code === 'KeyK' ? 'kick' : 'punch');
      return;
    }
    if ((e.code === 'KeyR' || key === 'r') && this.isDriving) {
      if (e.repeat) return;
      this.resetCarToRoad();
      return;
    }
    if ((e.code === 'KeyH' || key === 'h') && this.isDriving) {
      if (e.repeat) return;
      this.triggerHorn();
      return;
    }

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp' || key === 'w') {
      this.keys.forward = true;
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown' || key === 's') {
      this.keys.backward = true;
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || key === 'a') {
      this.keys.left = true;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || key === 'd') {
      this.keys.right = true;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
      this.isSprinting = true;
    } else if (e.code === 'Space' || e.key === ' ') {
      if (this.isDriving) {
        this.keys.handbrake = true;
      } else {
        this.keys.jump = true;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const key = e.key?.toLowerCase() ?? '';
    if (e.code === 'KeyW' || e.code === 'ArrowUp' || key === 'w') {
      this.keys.forward = false;
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown' || key === 's') {
      this.keys.backward = false;
    } else if (e.code === 'KeyA' || e.code === 'ArrowLeft' || key === 'a') {
      this.keys.left = false;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || key === 'd') {
      this.keys.right = false;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift') {
      this.isSprinting = false;
    } else if (e.code === 'Space' || e.key === ' ') {
      this.keys.handbrake = false;
      this.keys.jump = false;
      soundEngine.setTireScreech(false);
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.activeCameraPointerId !== null) return;
    this.activeCameraPointerId = e.pointerId;
    this.isPointerDown = true;
    this.prevPointerX = e.clientX;
    this.prevPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isPointerDown || e.pointerId !== this.activeCameraPointerId) return;
    const deltaX = e.clientX - this.prevPointerX;
    const deltaY = e.clientY - this.prevPointerY;
    this.prevPointerX = e.clientX;
    this.prevPointerY = e.clientY;

    this.yaw -= deltaX * 0.0035;
    this.pitch -= deltaY * 0.0035;
    this.pitch = Math.max(-0.25, Math.min(Math.PI / 3, this.pitch));
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== this.activeCameraPointerId) return;
    this.isPointerDown = false;
    this.activeCameraPointerId = null;
  };

  private onResize = () => {
    if (!this.container || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const aspect = width / height;
    this.camera.aspect = aspect;
    // On mobile portrait (aspect < 1.0), adjust FOV so horizontal framing is comfortable
    if (aspect < 1.0) {
      this.camera.fov = Math.min(84, Math.max(65, 65 / Math.max(0.65, aspect)));
    } else {
      this.camera.fov = 65;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postfx?.setSize(width, height);
  };

  public teleportTo(stationId: GameId) {
    const station = this.stations.find((s) => s.id === stationId);
    if (!station) return;

    soundEngine.playPlace('X');
    this.isAutodrive = false;
    this.activeAutodriveLane = null;
    this.autodriveTarget = null;
    this.autodriveTargetLabel = null;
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

    this.chunkManager.updatePlayerPosition(landingPos.x, landingPos.z, 0, 0);
    this.chunkManager.processChunkQueue();
    this.checkProximity();
  }

  public teleportToPosition(x: number, y: number, z: number) {
    soundEngine.playPlace('X');
    this.isAutodrive = false;
    this.activeAutodriveLane = null;
    this.autodriveTarget = null;
    this.autodriveTargetLabel = null;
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
    this.chunkManager.updatePlayerPosition(landingPos.x, landingPos.z, 0, 0);
    this.chunkManager.processChunkQueue();
    this.checkProximity();
  }

  /**
   * Aggregates all dynamically streamed chunk lanes plus permanent highway spines
   */
  public getAllRoadLanes(): WorldRoadLane[] {
    const lanes: WorldRoadLane[] = [];
    if (this.trafficManager) {
      lanes.push(...this.trafficManager.extractWorldLanes());
    }
    lanes.push(...getRingLanes());

    // (The old hard-coded "permanent highway" lanes at x=+/-4.4 and z=+/-3.5 had no road under them:
    //  they sat on grass between chunks and dragged autodrive off-road. Only real chunk lanes now.)
    return lanes;
  }

  public resetCarToRoad() {
    if (!this.playerCar) return;
    const carPos = this.playerCar.group.position;
    const allLanes = this.getAllRoadLanes();

    let targetX = 44.4;
    let targetZ = Number.isFinite(carPos.z) ? carPos.z : 0;
    let targetYaw = 0;

    // Find nearest road lane centerline
    if (allLanes.length > 0) {
      let nearestDist = Infinity;
      for (const lane of allLanes) {
        const toCar = new THREE.Vector3().subVectors(carPos, lane.worldStart);
        const t = Math.max(0, Math.min(lane.length, toCar.dot(lane.direction)));
        const proj = lane.worldStart.clone().addScaledVector(lane.direction, t);
        const d = carPos.distanceTo(proj);
        if (d < nearestDist) {
          nearestDist = d;
          targetX = proj.x;
          targetZ = proj.z;
          targetYaw = Math.atan2(lane.direction.x, lane.direction.z);
        }
      }
    }

    if (this.vehiclePhysics) {
      this.vehiclePhysics.setPosition(targetX, 0, targetZ, targetYaw);
    }
    this.playerCar.group.position.set(targetX, 0, targetZ);
    this.playerCar.group.rotation.set(0, targetYaw, 0);
    this.playerCar.speed = 0;
    this.activeAutodriveLane = null;
    soundEngine.playWhoosh();
  }

  /**
   * Road-Aware Autonomous Driving System
   * Detects the nearest active road lane, follows road curves and intersections,
   * uses Pure Pursuit lookahead path tracking, and prevents circular runaway.
   */
  private calculateAutodriveControls(): { throttle: number; steer: number } {
    const carPos = this.playerCar.group.position;
    const carRot = this.playerCar.group.rotation.y;
    const currentSpeed = this.vehiclePhysics ? this.vehiclePhysics.speed : this.playerCar.speed;

    // Car forward direction vector in world space (+Z rotated by carRot)
    const carForward = new THREE.Vector3(Math.sin(carRot), 0, Math.cos(carRot));

    // Goal-seeking arrival check when navigating to a specific destination
    if (this.autodriveTarget) {
      const distGoal = carPos.distanceTo(this.autodriveTarget);
      if (distGoal < 10.5) {
        const arrivedLabel = this.autodriveTargetLabel || 'Destination';
        this.autodriveTarget = null;
        this.autodriveTargetLabel = null;
        this.activeAutodriveLane = null;
        this.isAutodrive = false;
        soundEngine.playWin();
        void arrivedLabel;
        return { throttle: -0.6, steer: 0 };
      }

      // Final approach (< 28m): leave highway lane and steer straight into destination entrance
      if (distGoal < 28.0) {
        const dxG = this.autodriveTarget.x - carPos.x;
        const dzG = this.autodriveTarget.z - carPos.z;
        const cosR = Math.cos(carRot);
        const sinR = Math.sin(carRot);
        const lx = dxG * cosR - dzG * sinR;
        const lz = dxG * sinR + dzG * cosR;
        const steerG = lz < 0 ? (lx >= 0 ? -0.85 : 0.85) : THREE.MathUtils.clamp(-(2.0 * lx) / Math.max(2, lx * lx + lz * lz) * 3.8, -0.85, 0.85);
        return { throttle: distGoal < 16 ? 0.32 : 0.55, steer: steerG };
      }
    }

    const allLanes = this.getAllRoadLanes();
    if (allLanes.length === 0) {
      return { throttle: 0.5, steer: 0 };
    }

    // Helper to test if a lane is valid and get progress/distance
    const evaluateLane = (l: WorldRoadLane) => {
      const toCar = new THREE.Vector3().subVectors(carPos, l.worldStart);
      const projDist = toCar.dot(l.direction);
      const clampedProj = Math.max(0, Math.min(l.length, projDist));
      const projPoint = l.worldStart.clone().addScaledVector(l.direction, clampedProj);
      const lateralDist = carPos.distanceTo(projPoint);
      const headingAlign = carForward.dot(l.direction);
      return { projDist, clampedProj, projPoint, lateralDist, headingAlign };
    };

    // 1. Maintain or acquire active road lane
    let lane = this.activeAutodriveLane;

    if (lane) {
      const evalCurrent = evaluateLane(lane);
      // If we traversed past the end of this lane (or are excessively off-track > 18m), find next continuous lane
      if (evalCurrent.projDist >= lane.length - 3.5 || evalCurrent.lateralDist > 18.0) {
        const endPoint = lane.worldEnd;
        const candidates = allLanes.filter((cand) => {
          if (cand.id === lane!.id) return false;
          return cand.worldStart.distanceTo(endPoint) < 5.0;
        });

        if (candidates.length > 0) {
          if (this.autodriveTarget) {
            candidates.sort(
              (a, b) => a.worldEnd.distanceTo(this.autodriveTarget!) - b.worldEnd.distanceTo(this.autodriveTarget!)
            );
            lane = candidates[0];
          } else {
            // Prefer straight-ahead continuation
            // Pick the MOST aligned continuation. Turn arcs start nearly straight too, so a
            // first-match ">0.7" test kept choosing a turn at every junction -> circling a block.
            const cur = lane!;
            lane = candidates.reduce((best, c) =>
              c.direction.dot(cur.direction) > best.direction.dot(cur.direction) ? c : best
            );
          }
          this.activeAutodriveLane = lane;
        } else {
          lane = null; // Re-evaluate nearest lane
        }
      }
    }

    // If no active lane, find the best road lane on the entire map
    if (!lane) {
      let bestLane: WorldRoadLane | null = null;
      let lowestScore = Infinity;

      for (const candidate of allLanes) {
        const { lateralDist, headingAlign, projDist } = evaluateLane(candidate);
        if (projDist >= -8 && projDist <= candidate.length + 8) {
          const goalBias = this.autodriveTarget
            ? candidate.worldEnd.distanceTo(this.autodriveTarget) * 0.45
            : 0;
          // Weighted score: distance penalty + alignment reward + optional destination bias
          const score = lateralDist - headingAlign * 5.5 + goalBias;
          if (score < lowestScore) {
            lowestScore = score;
            bestLane = candidate;
          }
        }
      }

      lane = bestLane || allLanes[0];
      this.activeAutodriveLane = lane;
    }

    // 2. Pure Pursuit Lookahead Target Point on the Road Lane
    const { clampedProj } = evaluateLane(lane);
    const lookaheadDist = Math.max(7.0, Math.min(16.0, 5.0 + Math.abs(currentSpeed) * 0.35));
    const targetProgress = clampedProj + lookaheadDist;

    let targetPoint: THREE.Vector3;
    if (targetProgress <= lane.length) {
      targetPoint = lane.worldStart.clone().addScaledVector(lane.direction, targetProgress);
    } else {
      const overflow = targetProgress - lane.length;
      const cur = lane!;
      const connected = allLanes
        .filter((cand) => cand.id !== cur.id && cand.worldStart.distanceTo(cur.worldEnd) < 5.0)
        .sort((p, q) => q.direction.dot(cur.direction) - p.direction.dot(cur.direction))[0];
      if (connected) {
        targetPoint = connected.worldStart.clone().addScaledVector(connected.direction, Math.min(connected.length, overflow));
      } else {
        targetPoint = lane.worldEnd.clone().addScaledVector(lane.direction, overflow);
      }
    }

    // 3. Pure Pursuit Curvature Calculation in Vehicle Local Coordinates
    const deltaX = targetPoint.x - carPos.x;
    const deltaZ = targetPoint.z - carPos.z;

    const cosR = Math.cos(carRot);
    const sinR = Math.sin(carRot);
    const localX = deltaX * cosR - deltaZ * sinR;
    const localZ = deltaX * sinR + deltaZ * cosR;

    const lookDistSq = Math.max(1.0, localX * localX + localZ * localZ);
    // Curvature kappa = 2 * localX / (L_d^2)
    // In vehicle local coords, +localX is LEFT (carLeft = (cosR, 0, -sinR)),
    // while VehiclePhysics expects negative steer for LEFT and positive steer for RIGHT.
    const curvature = (2.0 * localX) / lookDistSq;

    let steer: number;
    if (localZ < 0) {
      // Target is behind the car: turn sharply toward the target side
      steer = localX >= 0 ? -0.85 : 0.85;
    } else {
      steer = Math.max(-0.85, Math.min(0.85, -curvature * 3.8));
    }

    // 4. Smooth Throttle & Obstacle Braking
    let throttle = 0.85;

    // Reduce speed when executing sharper turns
    if (Math.abs(steer) > 0.32) {
      throttle = 0.42;
    }

    // Traffic Car Proximity Sensing: Brake if another traffic car is directly ahead in our lane
    if (this.trafficManager && this.trafficManager.vehicles.length > 0) {
      for (const tv of this.trafficManager.vehicles) {
        if (tv.isDespawned) continue;
        const toTv = tv.group.position.clone().sub(carPos);
        const forwardDist = toTv.dot(carForward);
        const lateralDist = Math.abs(toTv.x * cosR - toTv.z * sinR);

        if (forwardDist > 0 && forwardDist < 16.0 && lateralDist < 3.2) {
          // Obstacle ahead! Apply deceleration or brake
          throttle = forwardDist < 8.0 ? -0.8 : 0.0;
          break;
        }
      }
    }

    return { throttle, steer };
  }

  /** Pulls a desired 3rd-person camera point forward if a static house/wall sits between focus and camera */
  private clampCameraAgainstBuildings(pivot: THREE.Vector3, desiredCamPos: THREE.Vector3): THREE.Vector3 {
    const dir = desiredCamPos.clone().sub(pivot);
    const maxDist = dir.length();
    if (maxDist < 0.3) return desiredCamPos;
    dir.divideScalar(maxDist);
    const hitDist = PhysicsWorld.getInstance().castStaticRayDistance(
      pivot.x,
      pivot.y,
      pivot.z,
      dir.x,
      dir.y,
      dir.z,
      maxDist
    );
    if (hitDist < maxDist) {
      const safeDist = Math.max(1.1, hitDist - 0.35);
      return pivot.clone().addScaledVector(dir, safeDist);
    }
    return desiredCamPos;
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.05);
    // Roads dry off / soak up gradually (~3 s) when day turns to night
    const wet = surfaceUniforms.uWet;
    wet.value += (this.wetTarget - wet.value) * Math.min(1, delta * 1.2);

    // Auto-adaptive performance scaler when running in 'auto' quality mode
    if (this.qualityMode === 'auto' && this.renderer) {
      this.perfAccum += rawDelta;
      this.perfFrames++;
      if (this.perfAccum >= 2.0) {
        const avgFps = this.perfFrames / this.perfAccum;
        this.perfAccum = 0;
        this.perfFrames = 0;
        if (avgFps < 28 && this.autoPerfTier < 2) {
          this.autoPerfTier++;
          if (this.autoPerfTier === 1) {
            this.renderer.setPixelRatio(1.0);
            this.chunkManager.activeRadius = 1;
          } else if (this.autoPerfTier === 2) {
            this.renderer.shadowMap.enabled = false;
            this.sunLight.castShadow = false;
          }
        }
      }
    }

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

    if (this.hijackAnim) {
      this.hijackAnim.t += delta;
      const p = Math.min(1, this.hijackAnim.t / this.hijackAnim.duration);
      const carPos = this.hijackAnim.targetEntry.car.group.position;
      const carYaw = this.hijackAnim.targetEntry.car.group.rotation.y;
      this._seatTarget
        .set(-0.3, 0.3, 0)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, carYaw)
        .add(carPos);
      const seatTarget = this._seatTarget;

      this.avatar.group.position.lerpVectors(this.hijackAnim.startPos, seatTarget, p);
      this.avatar.group.position.y += Math.sin(p * Math.PI) * 0.65;
      this.hijackAnim.targetEntry.car.setDoorOpen(Math.sin(p * Math.PI));
      const dx = seatTarget.x - this.hijackAnim.startPos.x;
      const dz = seatTarget.z - this.hijackAnim.startPos.z;
      if (Math.hypot(dx, dz) > 0.05) {
        this.avatar.group.rotation.y = Math.atan2(dx, dz);
      }
      this.avatar.update(delta, true, true, p > 0.2 && p < 0.85);

      if (p >= 1) {
        const entry = this.hijackAnim.targetEntry;
        this.hijackAnim = null;
        this.enterVehicle(entry);
      }
    } else if (this.isDriving) {
      this.updateDriving(delta);
    } else {
      this.updateWalking(delta);
    }

    // Advance temporary Espresso Stamina Boost timer
    if (this.staminaBoostTimer > 0) {
      this.staminaBoostTimer = Math.max(0, this.staminaBoostTimer - delta);
    }

    // 3. Step autonomous AI traffic simulation across road network
    const activePos = this.isDriving ? this.playerCar.group.position : this.playerPosition;
    if (this.trafficManager) {
      this.trafficManager.update(delta, activePos, this.isDriving);
    }

    if (Math.random() < 0.03) {
      this.pruneAbandonedHijackedCars();
    }

    this.checkProximity();
    this.npcManager?.update(delta, activePos, this.camera.position, this.isDriving);
    this.rivalManager?.update(delta, activePos, this.camera.position, this.getAllRoadLanes());
    this.updateRemoteFriendVisual(delta);

    // Multi-agent Spectator Camera override when watching an AI Rival
    const spectateTarget = this.rivalManager?.getSpectatedCameraTarget();
    if (spectateTarget) {
      const dist = spectateTarget.isCar ? 9.5 : 5.2;
      const h = spectateTarget.isCar ? 4.0 : 2.3;
      this._spectateDesiredPos.set(
        spectateTarget.position.x - Math.sin(spectateTarget.yaw) * dist,
        h,
        spectateTarget.position.z - Math.cos(spectateTarget.yaw) * dist
      );
      this.camera.position.lerp(this._spectateDesiredPos, 1 - Math.exp(-8 * delta));
      this._spectateLookTarget.set(
        spectateTarget.position.x,
        spectateTarget.isCar ? 1.3 : 1.5,
        spectateTarget.position.z
      );
      this._camTarget.lerp(this._spectateLookTarget, 1 - Math.exp(-10 * delta));
      this.camera.lookAt(this._camTarget);
    }

    if (this.carProximityRing) {
      // Highlight either the nearest road traffic car or parked car
      this.carProximityRing.visible = !this.isDriving && !this.hijackAnim && this.isNearCar;
      if (this.carProximityRing.visible) {
        const targetGroup = this.nearTrafficCar
          ? this.nearTrafficCar.group
          : this.playerCar.group;
        this.carProximityRing.position.set(targetGroup.position.x, 0.04, targetGroup.position.z);
        this.carProximityRing.rotation.z = targetGroup.rotation.y;
        (this.carProximityRing.material as THREE.MeshBasicMaterial).color.set(
          this.nearTrafficCar ? 0xf59e0b : 0x10b981
        );
        const scale = 1.0 + Math.sin(Date.now() * 0.005) * 0.1;
        this.carProximityRing.scale.set(scale, scale, 1);
      }
    }

    for (let i = 0; i < this.stationBillboards.length; i++) {
      this.stationBillboards[i].lookAt(this.camera.position);
    }

    for (const sp of this.rooftopSpinners) {
      sp.rotation.z += delta * 1.1;
    }
    const pulseNow = Date.now() * 0.004;
    for (const pr of this.speedTrapPulses) {
      const s = 1.0 + Math.sin(pulseNow) * 0.12;
      pr.scale.set(s, s, 1);
    }

    const actorPos = this.isDriving ? this.playerCar.group.position : this.playerPosition;

    // Spin & collect Golden IRAYA Orbs
    for (const [orbId, mesh] of this.orbMeshes.entries()) {
      mesh.rotation.y += delta * 2.2;
      mesh.position.y = 1.35 + Math.sin(pulseNow + mesh.position.x) * 0.25;
      if (Math.hypot(actorPos.x - mesh.position.x, actorPos.z - mesh.position.z) < 3.8) {
        this.orbsGroup?.remove(mesh);
        this.orbMeshes.delete(orbId);
        const res = recordOrbCollected(orbId);
        soundEngine.playOrbCollect();
        const def = GOLDEN_ORBS.find((o) => o.id === orbId);
        this.onHintMessage?.(
          `✨ Orb Collected (${res.state.orbsCollected.length}/${GOLDEN_ORBS.length})${def ? `: ${def.label}` : ''} +80 🪙!`
        );
      }
    }

    // Active Timed City Mission check
    if (this.activeMission) {
      this.activeMission.timeLeft -= delta;
      const m = this.activeMission.def;
      if (Math.hypot(actorPos.x - m.dropoffX, actorPos.z - m.dropoffZ) < 16) {
        this.activeMission = null;
        this.clearGpsWaypoint();
        this.onWaypointArrived?.();
        recordMissionCompleted(m.rewardCoins, m.rewardXp);
        soundEngine.playWin();
        this.onHintMessage?.(`🏆 ${m.title} Complete! +${m.rewardCoins} 🪙 +${m.rewardXp} XP`);
        this.lastReportedMissionSec = -1;
        this.onMissionUpdate?.(null);
      } else if (this.activeMission.timeLeft <= 0) {
        this.activeMission = null;
        this.clearGpsWaypoint();
        this.onWaypointArrived?.();
        soundEngine.playThud(0.3, 95);
        this.onHintMessage?.(`⏱️ Mission Expired: ${m.title} — try again!`);
        this.lastReportedMissionSec = -1;
        this.onMissionUpdate?.(null);
      } else {
        const secLeft = Math.ceil(this.activeMission.timeLeft);
        if (secLeft !== this.lastReportedMissionSec) {
          this.lastReportedMissionSec = secLeft;
          this.onMissionUpdate?.({
            id: m.id,
            title: m.title,
            dropoffLabel: m.dropoffLabel,
            dropoffX: m.dropoffX,
            dropoffZ: m.dropoffZ,
            timeLeft: secLeft,
          });
        }
      }
    }

    if (this.waypointBeaconGroup && this.activeWaypoint) {
      const dMesh = this.waypointBeaconGroup.getObjectByName('diamond');
      if (dMesh) dMesh.rotation.y += delta * 2.2;
      if (Math.hypot(actorPos.x - this.activeWaypoint.x, actorPos.z - this.activeWaypoint.z) < 16) {
        const lbl = this.activeWaypoint.label;
        this.clearGpsWaypoint();
        soundEngine.playWin();
        this.onHintMessage?.(`📍 Arrived at ${lbl}!`);
        this.onWaypointArrived?.();
      }
    }

    if (this.isDriving && this.playerCar) {
      const nowMs = performance.now();
      const cPos = this.playerCar.group.position;
      const speedAbs = Math.abs(this.playerCar.speed);
      const kmh = Math.round(speedAbs * 3.6);

      const banked = this.vehiclePhysics?.consumeBankedDrift() || 0;
      if (banked >= 100) {
        const bonusCoins = Math.min(80, Math.max(10, Math.round(banked / 40)));
        addCoinsAndXp(bonusCoins, Math.round(bonusCoins * 0.8));
        this.onHintMessage?.(`🔥 Drift Banked (+${banked} pts) -> +${bonusCoins} 🪙!`);
      }

      if (speedAbs > 10 && nowMs - this.lastRampLaunchAt > 1600) {
        for (const rmp of STUNT_RAMPS) {
          if (Math.hypot(cPos.x - rmp.x, cPos.z - rmp.z) < 4.5) {
            this.lastRampLaunchAt = nowMs;
            this.vehiclePhysics?.launchVertical(11.5, 6.0);
            recordRampStunt(rmp.id);
            soundEngine.playWin();
            this.onHintMessage?.(`🛫 STUNT AIR (${rmp.label})! +${kmh} km/h`);
            break;
          }
        }
      }

      if (nowMs - this.lastTrapFlashAt > 4000) {
        for (const trp of SPEED_TRAPS) {
          if (kmh >= trp.minKmh && Math.hypot(cPos.x - trp.x, cPos.z - trp.z) < 11) {
            this.lastTrapFlashAt = nowMs;
            const isRec = kmh > this.bestTrapKmh;
            if (isRec) this.bestTrapKmh = kmh;
            recordSpeedTrapHit(trp.id);
            soundEngine.playPlace('X');
            this.onHintMessage?.(
              `📸 ${trp.label}: ${kmh} km/h${isRec ? ' • NEW RECORD!' : ''}`
            );
            break;
          }
        }
      }
    }

    if (this.renderer) {
      if (this.postfx?.enabled) this.postfx.render();
      else this.renderer.render(this.scene, this.camera);
      mcpBridge.onAfterRender(this.renderer.domElement);
    }
  };

  private updateDriving(delta: number) {
    let manualThrottle = 0;
    if (this.keys.forward) {
      manualThrottle = 1;
    } else if (this.keys.backward) {
      manualThrottle = -1;
    } else if (this.virtualJoystick.y < -0.45) {
      manualThrottle = 1;
    } else if (this.virtualJoystick.y > 0.45) {
      manualThrottle = -1;
    }

    let manualSteer = 0;
    if (this.keys.left) {
      manualSteer = -1;
    } else if (this.keys.right) {
      manualSteer = 1;
    } else if (Math.abs(this.virtualJoystick.x) > 0.12) {
      manualSteer = Math.max(-1, Math.min(1, this.virtualJoystick.x));
    }

    let throttle = manualThrottle;
    let steer = manualSteer;

    if (this.isAutodrive) {
      const auto = this.calculateAutodriveControls();
      throttle = manualThrottle !== 0 ? manualThrottle : auto.throttle;
      if (manualSteer !== 0) {
        steer = manualSteer;
        // Clear cached lane so autodrive re-acquires the new road/direction after manual turn
        this.activeAutodriveLane = null;
        this.autodriveTarget = null;
        this.autodriveTargetLabel = null;
      } else {
        steer = auto.steer;
      }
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
      this.playerCar.updateWheelVisuals(delta, this.vehiclePhysics.speed, this.vehiclePhysics.steerAngle);
      this.playerCar.updateDriftSmoke(delta, this.vehiclePhysics.isDrifting);
      this.playerCar.updateVisualEffects(delta, this.vehiclePhysics.isBoosting);
      const crash = this.vehiclePhysics.consumeImpact();
      if (crash > 0) soundEngine.playThud(Math.min(0.5, 0.12 + crash * 0.012), 70 + Math.min(60, crash * 2));
      this.playerCar.setBrakingState(throttle < 0 || this.keys.handbrake);
    } else {
      this.playerCar.update(delta, throttle, steer, this.keys.handbrake);
      this.playerCar.updateVisualEffects(delta, this.isSprinting && throttle > 0);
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

    const carPos = this.playerCar.group.position;
    const carRot = this.playerCar.group.rotation.y;

    const followDist = 8.5 + (Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed) * 3.5;
    const camOffset = new THREE.Vector3(
      -Math.sin(carRot) * followDist,
      3.8,
      -Math.cos(carRot) * followDist
    );

    // Smooth, frame-rate independent trailing chase camera interpolation (AAA feel without chord-cutting or jitter)
    const carPivot = carPos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const targetCamPos = this.clampCameraAgainstBuildings(carPivot, carPos.clone().add(camOffset));
    const speedRatioCam = Math.min(1.0, Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed);
    const camLerpRate = 9.0 + speedRatioCam * 4.0;
    const camAlpha = 1.0 - Math.exp(-camLerpRate * delta);
    if (!this.rivalManager?.getSpectatedCameraTarget()) {
      this.camera.position.lerp(targetCamPos, camAlpha);
      this._camTarget.lerp(carPos.clone().add(new THREE.Vector3(0, 1.3, 0)), camAlpha);
      this.camera.lookAt(this._camTarget);
    }
  }

  private updateWalking(delta: number) {
    const isRunning = this.isSprinting || this.mobileSprinting;
    const staminaMul = this.staminaBoostTimer > 0 ? 1.25 : 1.0;
    const targetSpeed = (isRunning ? this.speed * 1.85 : this.speed) * staminaMul;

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
      let angleDiff = targetAngle - this.avatar.group.rotation.y;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      this.avatar.group.rotation.y += angleDiff * Math.min(1.0, delta * 14);
    }

    this.avatar.update(delta, isMoving, isRunning, !isGrounded);
    this.chunkManager.updatePlayerPosition(this.playerPosition.x, this.playerPosition.z, 0, 0);

    // Subtle FOV boost while running on foot
    const aspect = this.camera.aspect || 1;
    const baseFov = aspect < 1.0 ? Math.min(84, Math.max(65, 65 / Math.max(0.65, aspect))) : 65;
    const desiredFov = isRunning && isMoving ? baseFov + 5 : baseFov;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, Math.min(1, delta * 8));
      this.camera.updateProjectionMatrix();
    }

    // Follow camera with smooth interpolation
    const camOffset = new THREE.Vector3(
      Math.sin(this.yaw) * this.cameraDistance * Math.cos(this.pitch),
      this.cameraHeight + Math.sin(this.pitch) * this.cameraDistance,
      Math.cos(this.yaw) * this.cameraDistance * Math.cos(this.pitch)
    );

    const walkPivot = this.playerPosition.clone().add(new THREE.Vector3(0, 1.45, 0));
    const targetWalkCam = this.clampCameraAgainstBuildings(walkPivot, this.playerPosition.clone().add(camOffset));
    if (!this.rivalManager?.getSpectatedCameraTarget()) {
      this.camera.position.lerp(targetWalkCam, Math.min(1.0, delta * 12.0));
      this._camTarget.lerp(this.playerPosition.clone().add(new THREE.Vector3(0, 1.4, 0)), Math.min(1.0, delta * 14.0));
      this.camera.lookAt(this._camTarget);
    }
  }

  private checkProximity() {
    const checkPos = this.isDriving ? this.playerCar.group.position : this.playerPosition;

    if (!this.isDriving && !this.hijackAnim) {
      const nearestParked = this.findNearestCar();
      const nearestTraffic = this.findNearestTrafficCar();
      const parkedDist = nearestParked
        ? this.playerPosition.distanceTo(nearestParked.car.group.position)
        : Infinity;
      const trafficDist = nearestTraffic
        ? this.playerPosition.distanceTo(nearestTraffic.group.position)
        : Infinity;

      let nearCar = false;
      let isTraffic = false;
      let name = '';
      if (nearestTraffic && trafficDist < parkedDist) {
        nearCar = true;
        isTraffic = true;
        name = `${nearestTraffic.spec.name} (Road)`;
        this.nearTrafficCar = nearestTraffic;
      } else if (nearestParked) {
        nearCar = true;
        isTraffic = false;
        name = nearestParked.spec.name;
        this.nearTrafficCar = null;
        this.playerCar = nearestParked.car;
        this.activeSpec = nearestParked.spec;
      } else {
        this.nearTrafficCar = null;
      }

      if (nearCar !== this.isNearCar || name !== this.nearCarName || isTraffic !== this.isNearTrafficCar) {
        this.isNearCar = nearCar;
        this.isNearTrafficCar = isTraffic;
        this.nearCarName = name;
        if (this.onCarProximityChange) this.onCarProximityChange(nearCar, name, isTraffic);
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

    let closestLandmark: CityLandmarkDef | null = null;
    if (!closestStation) {
      let bestLmDist = 18.0;
      for (const lm of CITY_LANDMARKS) {
        const d = Math.hypot(checkPos.x - lm.x, checkPos.z - lm.z);
        if (d < bestLmDist) {
          bestLmDist = d;
          closestLandmark = lm;
        }
      }
    }
    if (closestLandmark !== this.currentNearbyLandmark) {
      this.currentNearbyLandmark = closestLandmark;
      this.onLandmarkChange?.(closestLandmark);
    }

    // Passive drive-through / walk-up triggers at Fuel EV Canopy and Hospital
    if (closestLandmark) {
      const now = performance.now();
      if (
        closestLandmark.id === 'fuel-station' &&
        this.isDriving &&
        this.vehiclePhysics &&
        this.vehiclePhysics.nitroFuel < 95 &&
        now - this.lastFuelRechargeAt > 6000
      ) {
        this.lastFuelRechargeAt = now;
        this.triggerLandmarkService('fuel-station');
      } else if (
        closestLandmark.id === 'city-hospital' &&
        !this.isDriving &&
        this.playerHealth < 100 &&
        now - this.lastMedicalHealAt > 6000
      ) {
        this.lastMedicalHealAt = now;
        this.triggerLandmarkService('city-hospital');
      }
    }
  }

  public getMultiplayerState() {
    const pos = this.isDriving && this.playerCar ? this.playerCar.group.position : this.playerPosition;
    const yaw = this.isDriving && this.playerCar ? this.playerCar.group.rotation.y : this.avatar.group.rotation.y;
    return {
      playerName: 'Friend',
      x: +pos.x.toFixed(2),
      z: +pos.z.toFixed(2),
      yaw: +yaw.toFixed(3),
      speed: this.isDriving && this.playerCar ? +this.playerCar.speed.toFixed(2) : 0,
      isDriving: this.isDriving,
      carSpecId: this.activeSpec?.id || 'roadster-gt',
      paintHex: this.playerCar?.currentAccentTint ?? null,
    };
  }

  private buildFriendNameplate(label: string): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(6, 18, 34, 0.9)';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, 248, 56, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`CO-OP • ${label.slice(0, 12)}`, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.65),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    );
    mesh.position.y = 2.9;
    return mesh;
  }

  public updateRemoteFriend(data: {
    playerName: string;
    x: number;
    z: number;
    yaw: number;
    speed: number;
    isDriving: boolean;
    carSpecId: string;
    paintHex?: number | null;
  }) {
    if (!this.remoteFriend) {
      const group = new THREE.Group();
      group.position.set(data.x, 0, data.z);
      const avatar = new VoxelAvatar({
        skinColor: 0xffdbac,
        hoodieColor: 0x10b981,
        pantsColor: 0x0f172a,
        hairColor: 0x111827,
        headphoneColor: 0x38bdf8,
      });
      const spec = CAR_SPECS.find((s) => s.id === data.carSpecId) || CAR_SPECS[0];
      const vehicle = new VoxelVehicle(spec.color, { enableSpotLights: false });
      if (data.paintHex) vehicle.applyAccentTint(data.paintHex);
      const nameplate = this.buildFriendNameplate(data.playerName || 'Friend');
      group.add(avatar.group, vehicle.group, nameplate);
      this.scene.add(group);
      this.remoteFriend = {
        group,
        avatar,
        vehicle,
        carSpecId: spec.id,
        paintHex: data.paintHex ?? null,
        nameplate,
        playerName: data.playerName || 'Friend',
        targetX: data.x,
        targetZ: data.z,
        targetYaw: data.yaw,
        speed: data.speed,
        isDriving: data.isDriving,
      };
    }

    const rf = this.remoteFriend;
    rf.targetX = data.x;
    rf.targetZ = data.z;
    rf.targetYaw = data.yaw;
    rf.speed = data.speed;
    rf.isDriving = data.isDriving;
    if (data.paintHex !== undefined && data.paintHex !== rf.paintHex) {
      rf.paintHex = data.paintHex ?? null;
      if (data.paintHex) rf.vehicle.applyAccentTint(data.paintHex);
    }
  }

  public clearRemoteFriend() {
    if (!this.remoteFriend) return;
    this.scene.remove(this.remoteFriend.group);
    this.remoteFriend = null;
  }

  public getRemoteFriendDistance(): number | null {
    if (!this.remoteFriend) return null;
    const pos = this.isDriving ? this.playerCar.group.position : this.playerPosition;
    return Math.round(pos.distanceTo(this.remoteFriend.group.position));
  }

  public warpToRemoteFriend() {
    if (!this.remoteFriend) return;
    const p = this.remoteFriend.group.position;
    this.teleportToPosition(p.x + 4.5, 0, p.z + 4.5);
  }

  private updateRemoteFriendVisual(delta: number) {
    const rf = this.remoteFriend;
    if (!rf) return;
    const alpha = Math.min(1, delta * 12);
    rf.group.position.x += (rf.targetX - rf.group.position.x) * alpha;
    rf.group.position.z += (rf.targetZ - rf.group.position.z) * alpha;

    // Shortest-angle yaw lerp
    let diff = rf.targetYaw - rf.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    rf.group.rotation.y += diff * alpha;

    rf.vehicle.group.visible = rf.isDriving;
    rf.avatar.group.visible = !rf.isDriving;
    if (rf.isDriving) {
      rf.vehicle.update(delta, rf.speed, 0, false);
    } else {
      const moving = Math.hypot(rf.targetX - rf.group.position.x, rf.targetZ - rf.group.position.z) > 0.04;
      rf.avatar.update(delta, moving, true, false);
    }
    rf.nameplate.lookAt(this.camera.position);
  }

  public syncGarageUpgrades() {
    if (!this.vehiclePhysics) return;
    const owned = getProgression().ownedUpgrades;
    this.vehiclePhysics.turboUpgrade = owned.includes('turbo-stage');
    this.vehiclePhysics.twinNitroUpgrade = owned.includes('twin-nitro');
  }

  public triggerHorn() {
    soundEngine.playCarHonk(getProgression().equippedHorn);
  }

  public startCityMission(missionId?: string): { ok: boolean; message: string } {
    const def = missionId
      ? CITY_MISSIONS.find((m) => m.id === missionId)
      : CITY_MISSIONS[Math.floor(Math.random() * CITY_MISSIONS.length)];
    if (!def) return { ok: false, message: 'Mission unavailable' };
    this.activeMission = { def, timeLeft: def.timeLimitSec };
    this.setGpsWaypoint(def.dropoffX, def.dropoffZ, def.dropoffLabel);
    soundEngine.playPlace('O');
    const msg = `🚚 ${def.title}: Reach ${def.dropoffLabel} in ${def.timeLimitSec}s (+${def.rewardCoins} 🪙)!`;
    this.onHintMessage?.(msg);
    this.onMissionUpdate?.({
      id: def.id,
      title: def.title,
      dropoffLabel: def.dropoffLabel,
      dropoffX: def.dropoffX,
      dropoffZ: def.dropoffZ,
      timeLeft: def.timeLimitSec,
    });
    return { ok: true, message: msg };
  }

  public cancelCityMission() {
    this.activeMission = null;
    this.clearGpsWaypoint();
    this.onMissionUpdate?.(null);
  }

  public setGpsWaypoint(x: number, z: number, label: string) {
    this.clearGpsWaypoint();
    this.activeWaypoint = { x, z, label };
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.2, 32),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 36, 12),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.25 })
    );
    beam.position.y = 18;
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    diamond.position.y = 6.2;
    diamond.name = 'diamond';
    g.add(ring, beam, diamond);
    this.scene.add(g);
    this.waypointBeaconGroup = g;
  }

  public clearGpsWaypoint() {
    this.activeWaypoint = null;
    if (this.waypointBeaconGroup) {
      this.scene.remove(this.waypointBeaconGroup);
      this.waypointBeaconGroup = null;
    }
  }

  public destroy() {
    soundEngine.stopCarEngine();
    soundEngine.setTireScreech(false);
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);

    if (this.container) {
      this.container.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);
    }

    this.npcManager?.dispose();
    this.rivalManager?.dispose();
    this.trafficManager?.dispose();
    this.vehiclePhysics?.destroy();
    this.playerPhysics?.destroy();
    CollisionSystem.getInstance().clearAll();

    if (this.renderer) {
      this.postfx?.dispose();
      this.dayEnvMap?.dispose();
      this.nightEnvMap?.dispose();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }
}
