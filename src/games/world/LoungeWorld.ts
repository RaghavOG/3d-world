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

  // Day / Night Cycle (Slowed down for peaceful cinematic experience)
  public timeOfDay = 14.0;
  public daySpeed = 0.025; // Slow, peaceful passage of time
  public autoCycle = true;
  private sunLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private sunMesh!: THREE.Mesh;
  private moonMesh!: THREE.Mesh;
  private starField!: THREE.Points;
  private clouds: THREE.Group[] = [];
  private streetLights: THREE.PointLight[] = [];
  private windowMeshes: THREE.Mesh[] = [];

  // Player & Avatar
  public avatar!: VoxelAvatar;
  public playerPosition = new THREE.Vector3(0, 0, 14);
  public yaw = 0;
  public pitch = 0.22;
  public speed = 8.5;
  public isSprinting = false;
  public isJumping = false;
  public verticalVelocity = 0;

  // Driveable Sports Car
  public playerCar!: VoxelVehicle;
  public isDriving = false;
  public isNearCar = false;
  private carProximityRing!: THREE.Mesh;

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
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 450);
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
      },
      {
        id: 'tictactoe-3d',
        title: '3D Cyber Arcade',
        category: 'Tabletop Arcade',
        status: 'Playable',
        icon: '❌⭕',
        position: new THREE.Vector3(-22, 0, -8),
        color: 0x00f0ff,
      },
      {
        id: 'connect4-3d',
        title: '3D Connect 4',
        category: 'Tabletop',
        status: 'In Development',
        icon: '🔴🟡',
        position: new THREE.Vector3(-22, 0, 10),
        color: 0xf43f5e,
      },
      {
        id: 'chess-3d',
        title: 'Grand Chess Pavilion',
        category: 'Tabletop',
        status: 'Planned',
        icon: '♟️',
        position: new THREE.Vector3(-22, 0, 28),
        color: 0xf59e0b,
      },
      {
        id: 'tower-stacker',
        title: '3D Tower Stacker',
        category: 'Arcade',
        status: 'In Development',
        icon: '🧱',
        position: new THREE.Vector3(22, 0, -8),
        color: 0x10b981,
      },
      {
        id: 'air-hockey',
        title: 'Air Hockey Lounge',
        category: 'Sports',
        status: 'In Development',
        icon: '🏒',
        position: new THREE.Vector3(22, 0, 10),
        color: 0x38bdf8,
      },
      {
        id: 'bowling',
        title: 'Ten-Pin Bowling Palace',
        category: 'Sports',
        status: 'Planned',
        icon: '🎳',
        position: new THREE.Vector3(22, 0, 28),
        color: 0xa855f7,
      },
      {
        id: 'pool-8ball',
        title: '8-Ball Billiards Club',
        category: 'Sports',
        status: 'Planned',
        icon: '🎱',
        position: new THREE.Vector3(0, 0, 38),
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

    this.setupCelestialLighting();
    this.buildCityInfrastructure();
    this.spawnEntities();
    this.buildGameBuildings();
    this.buildVoxelClouds();
    this.setupEventListeners();

    this.updateDayNightCycle(0);
    this.animate();
  }

  private setupCelestialLighting() {
    this.ambientLight = new THREE.AmbientLight(0x334155, 1.2);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 300;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // Glowing Sun Sphere
    const sunGeo = new THREE.SphereGeometry(7, 16, 16);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunMesh);

    // Glowing Moon Sphere
    const moonGeo = new THREE.SphereGeometry(5, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonMesh);

    // Starfield for night sky
    const starCount = 650;
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 400;
      starPositions[i + 1] = 45 + Math.random() * 140;
      starPositions[i + 2] = (Math.random() - 0.5) * 400;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, transparent: true });
    this.starField = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starField);

    this.scene.fog = new THREE.FogExp2(0x38bdf8, 0.006);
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

      // Clusters of puffy white voxel blocks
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

  public setTimeOfDay(hour: number) {
    this.timeOfDay = (hour + 24) % 24;
    this.updateDayNightCycle(0);
  }

  public toggleDayNight() {
    if (this.timeOfDay >= 6 && this.timeOfDay < 18) {
      this.setTimeOfDay(21);
    } else {
      this.setTimeOfDay(12);
    }
    soundEngine.playPlace('O');
  }

  private updateDayNightCycle(delta: number) {
    if (this.autoCycle && delta > 0) {
      this.timeOfDay = (this.timeOfDay + delta * this.daySpeed) % 24;
    }

    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const distance = 160;

    const sunX = Math.cos(angle) * distance;
    const sunY = Math.sin(angle) * distance;
    this.sunMesh.position.set(sunX, sunY, -25);
    this.sunLight.position.copy(this.sunMesh.position);

    this.moonMesh.position.set(-sunX, -sunY, -25);

    const isNight = this.timeOfDay < 5.5 || this.timeOfDay > 19.0;
    const isSunset = this.timeOfDay >= 17.5 && this.timeOfDay <= 19.5;
    const isSunrise = this.timeOfDay >= 5.0 && this.timeOfDay <= 7.0;

    if (isNight) {
      this.scene.background = new THREE.Color(0x060913);
      if (this.scene.fog) {
        this.scene.fog.color.set(0x060913);
        (this.scene.fog as THREE.FogExp2).density = 0.008;
      }
      this.ambientLight.color.set(0x1e293b);
      this.ambientLight.intensity = 0.65;
      this.sunLight.color.set(0x93c5fd);
      this.sunLight.intensity = 0.45;
      this.starField.visible = true;

      this.streetLights.forEach((l) => (l.intensity = 2.4));
      this.windowMeshes.forEach((w) => {
        (w.material as THREE.MeshBasicMaterial).color.set(0x38bdf8);
      });
      this.playerCar.leftHeadlightSpot.intensity = 5;
      this.playerCar.rightHeadlightSpot.intensity = 5;
    } else if (isSunset || isSunrise) {
      this.scene.background = new THREE.Color(0xf97316);
      if (this.scene.fog) {
        this.scene.fog.color.set(0xc2410c);
        (this.scene.fog as THREE.FogExp2).density = 0.007;
      }
      this.ambientLight.color.set(0xfb923c);
      this.ambientLight.intensity = 1.1;
      this.sunLight.color.set(0xfed7aa);
      this.sunLight.intensity = 1.3;
      this.starField.visible = false;
      this.streetLights.forEach((l) => (l.intensity = 1.2));
    } else {
      this.scene.background = new THREE.Color(0x38bdf8);
      if (this.scene.fog) {
        this.scene.fog.color.set(0x7dd3fc);
        (this.scene.fog as THREE.FogExp2).density = 0.005;
      }
      this.ambientLight.color.set(0xffffff);
      this.ambientLight.intensity = 1.4;
      this.sunLight.color.set(0xfffbeb);
      this.sunLight.intensity = 1.8;
      this.starField.visible = false;

      this.streetLights.forEach((l) => (l.intensity = 0.1));
      this.windowMeshes.forEach((w) => {
        (w.material as THREE.MeshBasicMaterial).color.set(0x0f172a);
      });
      this.playerCar.leftHeadlightSpot.intensity = 0.5;
      this.playerCar.rightHeadlightSpot.intensity = 0.5;
    }

    if (this.onTimeChange) {
      this.onTimeChange(this.timeOfDay, isNight);
    }
  }

  private spawnEntities() {
    // 1. High-Fidelity Minecraft Voxel Avatar
    this.avatar = new VoxelAvatar({
      skinColor: 0xffdbac,
      hoodieColor: 0x00f0ff,
      pantsColor: 0x1e293b,
      hairColor: 0x332211,
      headphoneColor: 0xf43f5e,
    });
    this.avatar.group.position.copy(this.playerPosition);
    this.scene.add(this.avatar.group);

    // 2. Driveable Sports Car
    this.playerCar = new VoxelVehicle(0x00f0ff);
    this.playerCar.group.position.set(3.5, 0, 10);
    this.scene.add(this.playerCar.group);

    // Glowing interaction ring under car
    const ringGeo = new THREE.RingGeometry(2.4, 2.7, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide });
    this.carProximityRing = new THREE.Mesh(ringGeo, ringMat);
    this.carProximityRing.rotation.x = -Math.PI / 2;
    this.carProximityRing.position.set(3.5, 0.04, 10);
    this.scene.add(this.carProximityRing);

    // 3. NPC Cars
    const npcColors = [0xf43f5e, 0xf59e0b, 0x10b981, 0x8b5cf6];
    const npcZ = [-32, -14, 8, 26];
    npcColors.forEach((col, i) => {
      const car = new VoxelVehicle(col);
      car.group.position.set(-3.5, 0, npcZ[i]);
      car.group.rotation.y = Math.PI;
      this.scene.add(car.group);
    });
  }

  private buildCityInfrastructure() {
    this.streetLights = [];
    this.windowMeshes = [];

    // Main Avenue (16m wide asphalt road)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
    const mainAvenue = new THREE.Mesh(new THREE.PlaneGeometry(16, 170), roadMat);
    mainAvenue.rotation.x = -Math.PI / 2;
    mainAvenue.position.set(0, 0.02, 0);
    mainAvenue.receiveShadow = true;
    this.scene.add(mainAvenue);

    // Cross Avenue
    const crossAvenue = new THREE.Mesh(new THREE.PlaneGeometry(130, 16), roadMat);
    crossAvenue.rotation.x = -Math.PI / 2;
    crossAvenue.position.set(0, 0.021, 0);
    crossAvenue.receiveShadow = true;
    this.scene.add(crossAvenue);

    // Yellow Double Lines
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const createStripe = (x: number, z: number, w: number, h: number) => {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(w, h), yellowMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.03, z);
      this.scene.add(stripe);
    };
    createStripe(-0.15, -48, 0.18, 74);
    createStripe(0.15, -48, 0.18, 74);
    createStripe(-0.15, 48, 0.18, 74);
    createStripe(0.15, 48, 0.18, 74);

    // White Zebra Crossings
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const createZebraCrossing = (centerX: number, centerZ: number, isHorizontal: boolean) => {
      for (let i = -6; i <= 6; i += 1.5) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(isHorizontal ? 0.8 : 3.5, isHorizontal ? 3.5 : 0.8),
          whiteMat
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(
          centerX + (isHorizontal ? i : 0),
          0.035,
          centerZ + (isHorizontal ? 0 : i)
        );
        this.scene.add(stripe);
      }
    };
    createZebraCrossing(0, -10, true);
    createZebraCrossing(0, 10, true);
    createZebraCrossing(-10, 0, false);
    createZebraCrossing(10, 0, false);

    // Sidewalks
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const createSidewalkBlock = (x: number, z: number, w: number, d: number) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), sidewalkMat);
      sw.position.set(x, 0.12, z);
      sw.receiveShadow = true;
      this.scene.add(sw);
    };
    createSidewalkBlock(-26, -50, 32, 78);
    createSidewalkBlock(26, -50, 32, 78);
    createSidewalkBlock(-26, 50, 32, 78);
    createSidewalkBlock(26, 50, 32, 78);

    // Trees (Proper Spacing & Elevated Canopy so Avatar passes underneath cleanly!)
    for (let z = -72; z <= 72; z += 18) {
      if (Math.abs(z) > 14) {
        this.createVoxelTree(-13.5, z, z % 36 === 0 ? 0xf472b6 : 0x15803d);
        this.createVoxelTree(13.5, z, z % 36 === 0 ? 0xf472b6 : 0x15803d);
      }
    }

    // Streetlamps with Night Sensors
    for (let z = -68; z <= 68; z += 22) {
      if (Math.abs(z) > 12) {
        this.createStreetlamp(-8.8, z, 0);
        this.createStreetlamp(8.8, z, Math.PI);
      }
    }

    // Street Furniture: Fire Hydrants & Park Benches
    for (let z = -58; z <= 58; z += 28) {
      if (Math.abs(z) > 14) {
        this.createHydrant(-9.5, z + 5);
        this.createParkBench(9.5, z + 5, -Math.PI / 2);
      }
    }

    // Surrounding Skyscraper Skyline
    const bldgMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.6 });
    const createSkylineBuilding = (x: number, z: number, w: number, h: number, d: number) => {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bldgMat);
      bldg.position.set(x, h / 2, z);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      this.scene.add(bldg);

      for (let y = 3.5; y < h - 2; y += 3) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.15, 0.5, d + 0.15),
          new THREE.MeshBasicMaterial({ color: 0x0f172a })
        );
        win.position.set(x, y, z);
        this.scene.add(win);
        this.windowMeshes.push(win);
      }
    };

    for (let x = -48; x <= 48; x += 16) {
      createSkylineBuilding(x, -72, 13, 24 + (Math.abs(x) % 10) * 3, 11);
      createSkylineBuilding(x, 72, 13, 24 + (Math.abs(x) % 10) * 3, 11);
    }
    for (let z = -52; z <= 52; z += 16) {
      createSkylineBuilding(-52, z, 11, 26 + (Math.abs(z) % 8) * 3, 13);
      createSkylineBuilding(52, z, 11, 26 + (Math.abs(z) % 8) * 3, 13);
    }
  }

  // Trees: Slim trunk (0.5x0.5) and Canopy starts at y = 2.5m so avatar passes underneath!
  private createVoxelTree(x: number, z: number, leafColor: number) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    // Slim trunk
    const trunk = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 2.7, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    trunk.position.y = 1.35;
    trunk.castShadow = true;
    tree.add(trunk);

    // Leaves Canopy begins at y = 2.5 (above player height of 1.85m!)
    const leafMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.7 });
    const leaves1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.4, 2.8), leafMat);
    leaves1.position.y = 3.2;
    leaves1.castShadow = true;

    const leaves2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 2.0), leafMat);
    leaves2.position.y = 4.3;
    leaves2.castShadow = true;

    tree.add(leaves1, leaves2);
    this.scene.add(tree);
  }

  private createHydrant(x: number, z: number) {
    const hydrant = new THREE.Group();
    hydrant.position.set(x, 0, z);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.6, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 })
    );
    body.position.y = 0.3;
    hydrant.add(body);
    this.scene.add(hydrant);
  }

  private createParkBench(x: number, z: number, rotY: number) {
    const bench = new THREE.Group();
    bench.position.set(x, 0.12, z);
    bench.rotation.y = rotY;

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.08, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 })
    );
    seat.position.y = 0.35;

    const leg1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.35, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
    );
    leg1.position.set(-0.6, 0.175, 0);

    const leg2 = leg1.clone();
    leg2.position.set(0.6, 0.175, 0);

    bench.add(seat, leg1, leg2);
    this.scene.add(bench);
  }

  private createStreetlamp(x: number, z: number, rotY: number) {
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    lamp.rotation.y = rotY;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 4.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    pole.position.y = 2.3;
    pole.castShadow = true;

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
    );
    arm.position.set(0, 4.6, 0.55);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    bulb.position.set(0, 4.5, 1.1);

    const light = new THREE.PointLight(0x00f0ff, 0.1, 14);
    light.position.set(0, 4.5, 1.1);

    lamp.add(pole, arm, bulb, light);
    this.scene.add(lamp);
    this.streetLights.push(light);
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
        new THREE.PlaneGeometry(3.2, 1.6),
        new THREE.MeshBasicMaterial({ map: billboardTex, transparent: true })
      );
      billboard.position.y = st.id === 'wwe-fighters' ? 6.8 : 6.0;
      billboard.name = 'billboard';
      group.add(billboard);

      this.scene.add(group);
      this.stationObjects.push(group);
    });
  }

  public toggleDriveMode() {
    if (this.isDriving) {
      // Exit Car
      this.isDriving = false;
      soundEngine.stopCarEngine();
      this.avatar.setSittingPose(false);
      this.scene.add(this.avatar.group); // Detach from car
      this.playerPosition.copy(this.playerCar.group.position).add(new THREE.Vector3(-2.6, 0, 0));
      this.avatar.group.position.copy(this.playerPosition);
      this.avatar.group.visible = true;
      if (this.onDrivingChange) this.onDrivingChange(false);
    } else {
      // Enter Car (from anywhere or nearby)
      this.isDriving = true;
      soundEngine.startCarEngine();
      this.avatar.setSittingPose(true);
      // Place seated avatar directly inside car cockpit
      this.avatar.group.position.set(0, 0.35, -0.4);
      this.playerCar.group.add(this.avatar.group);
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
          this.verticalVelocity = 8.5;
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
    if (this.isDriving) {
      this.playerCar.group.position.copy(station.position).add(new THREE.Vector3(0, 0, 10));
      this.playerCar.speed = 0;
    } else {
      this.playerPosition.copy(station.position).add(new THREE.Vector3(0, 0, 10));
      this.avatar.group.position.copy(this.playerPosition);
    }
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();

    this.updateDayNightCycle(delta);

    // Drift clouds slowly across the sky
    this.clouds.forEach((c) => {
      c.position.x += delta * 1.2;
      if (c.position.x > 80) c.position.x = -80;
    });

    if (this.isDriving) {
      this.updateDriving(delta);
    } else {
      this.updateWalking(delta);
    }

    this.checkProximity();

    // Pulse car ring
    if (this.carProximityRing) {
      const scale = 1.0 + Math.sin(Date.now() * 0.005) * 0.1;
      this.carProximityRing.scale.set(scale, scale, 1);
    }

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

    // Update car ring location with car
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
      this.verticalVelocity -= 24 * delta;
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

    // Check car proximity when on foot
    if (!this.isDriving) {
      const carDist = this.playerPosition.distanceTo(this.playerCar.group.position);
      const nearCar = carDist < 6.5;
      if (nearCar !== this.isNearCar) {
        this.isNearCar = nearCar;
        if (this.onCarProximityChange) this.onCarProximityChange(nearCar);
      }
    }

    // Check game building proximity
    let closestStation: StationData | null = null;
    let minDistance = 9.0;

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
