import * as THREE from 'three';
import { mcpBridge } from '@/lib/mcpBridge';

export abstract class BaseGameEngine {
  protected container: HTMLElement | null = null;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer | null = null;
  protected animFrameId: number | null = null;
  protected clock: THREE.Clock;

  // Raycasting & Pointer
  protected raycaster: THREE.Raycaster;
  public pointer: THREE.Vector2;

  // Reusable vectors for zero-allocation tick loop
  protected _v1 = new THREE.Vector3();
  protected _v2 = new THREE.Vector3();

  // Camera Orbit parameters
  public enableOrbit = true;
  protected isDragging = false;
  protected dragStartX = 0;
  protected dragStartY = 0;
  protected prevPointerX = 0;
  protected prevPointerY = 0;
  protected target = new THREE.Vector3(0, 0, 0);
  protected spherical = { radius: 14, theta: Math.PI / 4, phi: Math.PI / 3 };
  protected minPhi = 0.15;
  protected maxPhi = Math.PI / 2.05;
  protected minRadius = 4;
  protected maxRadius = 40;

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-999, -999);
  }

  public init(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.updateCameraOrbit();

    this.setupLighting();
    this.setupEventListeners();
    this.setupGame();

    this.animate();
  }

  public setCameraTarget(x: number, y: number, z: number) {
    this.target.set(x, y, z);
    this.updateCameraOrbit();
  }

  protected updateCameraOrbit() {
    this.spherical.phi = Math.max(this.minPhi, Math.min(this.maxPhi, this.spherical.phi));
    this.spherical.radius = Math.max(this.minRadius, Math.min(this.maxRadius, this.spherical.radius));

    const x = this.target.x + this.spherical.radius * Math.sin(this.spherical.phi) * Math.sin(this.spherical.theta);
    const y = this.target.y + this.spherical.radius * Math.cos(this.spherical.phi);
    const z = this.target.z + this.spherical.radius * Math.sin(this.spherical.phi) * Math.cos(this.spherical.theta);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }

  protected setupLighting() {
    // Generous ambient light so tabletop/arena games are bright and clearly readable
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.95);
    this.scene.add(ambientLight);

    // Sky/ground hemisphere light for rich depth and contrast
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x475569, 1.25);
    this.scene.add(hemiLight);

    // Primary key directional light
    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    dirLight.position.set(8, 16, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 50;
    const d = 12;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    // Soft cyan fill light from opposite angle to prevent dark shadowed sides
    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    fillLight.position.set(-10, 12, -10);
    this.scene.add(fillLight);
  }

  private onResetEventBound = () => this.reset();

  protected setupEventListeners() {
    if (!this.container) return;

    this.container.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.container.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('iraya:reset', this.onResetEventBound);
  }

  private onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUpBound = (e: PointerEvent) => this.handlePointerUp(e);
  private onWheelBound = (e: WheelEvent) => this.handleWheel(e);
  private onResizeBound = () => this.handleResize();

  protected handlePointerDown(e: PointerEvent) {
    this.updatePointerCoords(e);
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    if (this.enableOrbit) {
      this.isDragging = true;
      this.prevPointerX = e.clientX;
      this.prevPointerY = e.clientY;
    }
    this.onGamePointerDown(e);
  }

  protected handlePointerMove(e: PointerEvent) {
    this.updatePointerCoords(e);
    if (this.enableOrbit && this.isDragging) {
      const deltaX = e.clientX - this.prevPointerX;
      const deltaY = e.clientY - this.prevPointerY;
      this.prevPointerX = e.clientX;
      this.prevPointerY = e.clientY;

      this.spherical.theta -= deltaX * 0.007;
      this.spherical.phi -= deltaY * 0.007;
      this.updateCameraOrbit();
    }
    this.onGamePointerMove(e);
  }

  protected handlePointerUp(e: PointerEvent) {
    this.isDragging = false;
    this.onGamePointerUp(e);
  }

  protected handleWheel(e: WheelEvent) {
    if (!this.enableOrbit) return;
    this.spherical.radius += e.deltaY * 0.015;
    this.updateCameraOrbit();
  }

  protected handleResize() {
    if (!this.container || !this.renderer) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  protected updatePointerCoords(e: PointerEvent) {
    if (!this.container) return;
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = Math.min(this.clock.getDelta(), 0.05); // Strict cap against tab-switch delta spikes
    this.update(delta);
    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
      mcpBridge.onAfterRender(this.renderer.domElement);
    }
  };

  public destroy() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    if (this.container) {
      this.container.removeEventListener('pointerdown', this.onPointerDownBound);
      this.container.removeEventListener('wheel', this.onWheelBound);
    }

    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('iraya:reset', this.onResetEventBound);

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }

  // Abstract methods for each game to implement
  protected abstract setupGame(): void;
  protected abstract update(delta: number): void;
  protected abstract onGamePointerDown(e: PointerEvent): void;
  protected abstract onGamePointerMove(e: PointerEvent): void;
  protected abstract onGamePointerUp(e: PointerEvent): void;
  public abstract reset(): void;
}
