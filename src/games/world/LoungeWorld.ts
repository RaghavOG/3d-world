import * as THREE from 'three';
import { GameId } from '@/lib/types';
import { soundEngine } from '@/lib/soundEngine';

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

  // Player state
  public playerPosition = new THREE.Vector3(0, 1.7, 5);
  public playerVelocity = new THREE.Vector3(0, 0, 0);
  public yaw = 0; // Horizontal rotation
  public pitch = 0; // Vertical rotation
  public speed = 7.5;
  public isSprinting = false;

  // Input states
  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };
  public virtualJoystick = { x: 0, y: 0 }; // For mobile touch joystick

  // Interaction & Proximity
  public stations: StationData[] = [];
  public stationObjects: THREE.Group[] = [];
  public currentNearbyStation: StationData | null = null;
  public onProximityChange?: (station: StationData | null) => void;

  // Pointer dragging for camera look
  private isPointerDown = false;
  private prevPointerX = 0;
  private prevPointerY = 0;

  // Reusable vectors for zero allocation tick loop
  private _forward = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _moveDir = new THREE.Vector3();

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 150);
    this.clock = new THREE.Clock();
    this.initStationDefinitions();
  }

  private initStationDefinitions() {
    this.stations = [
      {
        id: 'tictactoe-3d',
        title: '3D Tic-Tac-Toe',
        category: 'Tabletop',
        status: 'Playable',
        icon: '❌⭕',
        position: new THREE.Vector3(-9, 0, -6),
        color: 0x00f0ff,
      },
      {
        id: 'connect4-3d',
        title: '3D Connect 4',
        category: 'Tabletop',
        status: 'In Development',
        icon: '🔴🟡',
        position: new THREE.Vector3(-9, 0, 2),
        color: 0xf43f5e,
      },
      {
        id: 'chess-3d',
        title: '3D Chess Pavilion',
        category: 'Tabletop',
        status: 'Planned',
        icon: '♟️',
        position: new THREE.Vector3(-9, 0, 10),
        color: 0xf59e0b,
      },
      {
        id: 'tower-stacker',
        title: '3D Tower Stacker',
        category: 'Arcade',
        status: 'In Development',
        icon: '🧱',
        position: new THREE.Vector3(9, 0, -6),
        color: 0x10b981,
      },
      {
        id: 'air-hockey',
        title: '3D Air Hockey',
        category: 'Sports',
        status: 'In Development',
        icon: '🏒',
        position: new THREE.Vector3(9, 0, 2),
        color: 0x38bdf8,
      },
      {
        id: 'bowling',
        title: 'Ten-Pin Bowling',
        category: 'Sports',
        status: 'Planned',
        icon: '🎳',
        position: new THREE.Vector3(9, 0, 10),
        color: 0xa855f7,
      },
      {
        id: 'mini-golf',
        title: '3D Mini Golf',
        category: 'Sports',
        status: 'Planned',
        icon: '⛳',
        position: new THREE.Vector3(0, 0, -12),
        color: 0x22c55e,
      },
      {
        id: 'pool-8ball',
        title: '8-Ball Billiards',
        category: 'Sports',
        status: 'Planned',
        icon: '🎱',
        position: new THREE.Vector3(0, 0, 12),
        color: 0x059669,
      },
      {
        id: 'darts-501',
        title: 'Darts 501',
        category: 'Target',
        status: 'In Development',
        icon: '🎯',
        position: new THREE.Vector3(-14, 0, -12),
        color: 0xe11d48,
      },
      {
        id: 'basketball',
        title: 'Basketball Shootout',
        category: 'Sports',
        status: 'Planned',
        icon: '🏀',
        position: new THREE.Vector3(14, 0, -12),
        color: 0xea580c,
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
    this.buildLoungeArchitecture();
    this.buildGameStations();
    this.setupEventListeners();

    this.animate();
  }

  private setupLighting() {
    // Atmospheric ambient light
    const ambient = new THREE.AmbientLight(0x1a2236, 1.2);
    this.scene.add(ambient);

    // Warm main chandelier over rotunda
    const mainLight = new THREE.PointLight(0xffffff, 2.5, 45);
    mainLight.position.set(0, 8, 0);
    mainLight.castShadow = true;
    this.scene.add(mainLight);

    // Accent directional light for gentle shadows
    const dir = new THREE.DirectionalLight(0x94a3b8, 1.0);
    dir.position.set(15, 25, 10);
    dir.castShadow = true;
    this.scene.add(dir);
  }

  private buildLoungeArchitecture() {
    // 1. Polished Reflective Dark Floor
    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090b12,
      roughness: 0.25,
      metalness: 0.8,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle neon grid border lines on floor
    const gridHelper = new THREE.GridHelper(56, 28, 0x00f0ff, 0x18233a);
    gridHelper.position.y = 0.01;
    this.scene.add(gridHelper);

    // 2. Central Rotunda Monument
    const rotundaGeo = new THREE.CylinderGeometry(3.5, 4.0, 0.4, 32);
    const rotundaMat = new THREE.MeshStandardMaterial({
      color: 0x111625,
      roughness: 0.3,
      metalness: 0.85,
    });
    const rotunda = new THREE.Mesh(rotundaGeo, rotundaMat);
    rotunda.position.set(0, 0.2, 0);
    rotunda.receiveShadow = true;
    this.scene.add(rotunda);

    // Floating Crystalline Logo
    const crystalGeo = new THREE.OctahedronGeometry(1.2, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      roughness: 0.1,
      metalness: 0.9,
      emissive: 0x003344,
      emissiveIntensity: 0.8,
      wireframe: true,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0, 2.6, 0);
    crystal.name = 'monumentCrystal';
    this.scene.add(crystal);

    // Perimeter boundary walls with glass glow
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x070910,
      roughness: 0.5,
      metalness: 0.6,
    });

    const createWall = (x: number, z: number, w: number, d: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 5, d), wallMat);
      wall.position.set(x, 2.5, z);
      wall.receiveShadow = true;
      this.scene.add(wall);
    };

    createWall(0, -28, 56, 1);
    createWall(0, 28, 56, 1);
    createWall(-28, 0, 1, 56);
    createWall(28, 0, 1, 56);

    // Architectural Glow Pillars
    const pillarPositions = [
      [-16, -16], [-16, 16], [16, -16], [16, 16],
      [-5, -5], [-5, 5], [5, -5], [5, 5],
    ];

    const pillarGeo = new THREE.CylinderGeometry(0.5, 0.6, 6, 16);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x121726,
      roughness: 0.3,
      metalness: 0.7,
    });

    pillarPositions.forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 3, pz);
      pillar.castShadow = true;
      this.scene.add(pillar);

      // Vertical LED strip on pillar
      const light = new THREE.PointLight(0x00f0ff, 1.2, 10);
      light.position.set(px, 2.5, pz);
      this.scene.add(light);
    });
  }

  private buildGameStations() {
    this.stationObjects = [];

    this.stations.forEach((st) => {
      const group = new THREE.Group();
      group.position.copy(st.position);

      // Station pedestal table
      const tableGeo = new THREE.CylinderGeometry(1.8, 2.2, 0.8, 32);
      const tableMat = new THREE.MeshStandardMaterial({
        color: 0x0f1422,
        roughness: 0.3,
        metalness: 0.8,
      });
      const table = new THREE.Mesh(tableGeo, tableMat);
      table.position.y = 0.4;
      table.castShadow = true;
      table.receiveShadow = true;
      group.add(table);

      // Glowing station edge ring
      const ringGeo = new THREE.RingGeometry(2.1, 2.3, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: st.color,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      group.add(ring);

      // Holographic Floating Icon Billboard
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;

      // Background rounded pill
      ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
      ctx.strokeStyle = st.status === 'Playable' ? '#00f0ff' : '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(10, 10, 236, 108, 24);
      ctx.fill();
      ctx.stroke();

      // Text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.title, 128, 55);

      ctx.fillStyle = st.status === 'Playable' ? '#10b981' : '#94a3b8';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(st.status === 'Playable' ? '● PLAYABLE' : 'COMING SOON', 128, 90);

      const billboardTex = new THREE.CanvasTexture(canvas);
      const billboardGeo = new THREE.PlaneGeometry(2.2, 1.1);
      const billboardMat = new THREE.MeshBasicMaterial({
        map: billboardTex,
        transparent: true,
      });
      const billboard = new THREE.Mesh(billboardGeo, billboardMat);
      billboard.position.y = 2.4;
      billboard.name = 'billboard';
      group.add(billboard);

      // Station specific mini procedural item on table
      if (st.id === 'tictactoe-3d') {
        const miniX = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.15, 0.8),
          new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x004455 })
        );
        miniX.rotation.y = Math.PI / 4;
        miniX.position.set(-0.3, 0.9, 0);

        const miniO = new THREE.Mesh(
          new THREE.TorusGeometry(0.3, 0.08, 16, 24),
          new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0x442c00 })
        );
        miniO.rotation.x = Math.PI / 2;
        miniO.position.set(0.3, 0.9, 0);

        group.add(miniX, miniO);
      } else if (st.id === 'pool-8ball') {
        const felt = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 0.1, 1.4),
          new THREE.MeshStandardMaterial({ color: 0x065f46 })
        );
        felt.position.y = 0.85;
        group.add(felt);
      } else if (st.id === 'bowling') {
        const lane = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.08, 2.4),
          new THREE.MeshStandardMaterial({ color: 0xb45309 })
        );
        lane.position.y = 0.84;
        group.add(lane);
      } else {
        // Generic glowing podium sphere
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.35, 16, 16),
          new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color, emissiveIntensity: 0.3 })
        );
        sphere.position.y = 1.0;
        group.add(sphere);
      }

      this.scene.add(group);
      this.stationObjects.push(group);
    });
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
    this.pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, this.pitch));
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
    // Position player slightly in front of the station
    const offset = new THREE.Vector3(0, 0, 3.2);
    this.playerPosition.copy(station.position).add(offset);
    this.playerPosition.y = 1.7;

    // Face the station table
    this.yaw = Math.PI;
    this.pitch = -0.15;
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();

    this.updateMovement(delta);
    this.checkProximity();

    // Rotate central crystalline monument
    const crystal = this.scene.getObjectByName('monumentCrystal');
    if (crystal) {
      crystal.rotation.y += delta * 0.8;
      crystal.rotation.x += delta * 0.4;
    }

    // Billboards face camera
    this.stationObjects.forEach((stObj) => {
      const bb = stObj.getObjectByName('billboard');
      if (bb) {
        bb.lookAt(this.camera.position);
      }
    });

    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private updateMovement(delta: number) {
    const currentSpeed = (this.isSprinting ? this.speed * 1.6 : this.speed) * delta;

    this._forward.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    this._right.set(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);

    this._moveDir.set(0, 0, 0);

    // Keyboard movement
    if (this.keys.forward) this._moveDir.add(this._forward);
    if (this.keys.backward) this._moveDir.sub(this._forward);
    if (this.keys.right) this._moveDir.add(this._right);
    if (this.keys.left) this._moveDir.sub(this._right);

    // Virtual Joystick movement (Mobile touch)
    if (Math.abs(this.virtualJoystick.y) > 0.1) {
      this._moveDir.addScaledVector(this._forward, -this.virtualJoystick.y);
    }
    if (Math.abs(this.virtualJoystick.x) > 0.1) {
      this._moveDir.addScaledVector(this._right, this.virtualJoystick.x);
    }

    if (this._moveDir.lengthSq() > 0.001) {
      this._moveDir.normalize();
      this.playerPosition.addScaledVector(this._moveDir, currentSpeed);
    }

    // Constrain within lounge room bounds (-26 to 26)
    this.playerPosition.x = Math.max(-25, Math.min(25, this.playerPosition.x));
    this.playerPosition.z = Math.max(-25, Math.min(25, this.playerPosition.z));
    this.playerPosition.y = 1.7;

    // Update camera position and orientation
    this.camera.position.copy(this.playerPosition);

    const lookTarget = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    ).add(this.playerPosition);

    this.camera.lookAt(lookTarget);
  }

  private checkProximity() {
    let closestStation: StationData | null = null;
    let minDistance = 4.2; // Interaction radius

    for (const station of this.stations) {
      const dist = this.playerPosition.distanceTo(station.position);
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
