import * as THREE from 'three';

export abstract class BaseGameEngine {
  protected container: HTMLElement | null = null;
  protected scene: THREE.Scene;
  protected camera: THREE.PerspectiveCamera;
  protected renderer: THREE.WebGLRenderer | null = null;
  protected animFrameId: number | null = null;
  protected clock: THREE.Clock;

  // Raycasting & Pointer
  protected raycaster: THREE.Raycaster;
  protected pointer: THREE.Vector2;

  // Reusable vectors for zero-allocation tick loop
  protected _v1 = new THREE.Vector3();
  protected _v2 = new THREE.Vector3();

  // Camera Orbit parameters
  protected isDragging = false;
  protected prevPointerX = 0;
  protected prevPointerY = 0;
  protected spherical = { radius: 14, theta: Math.PI / 4, phi: Math.PI / 3 };
  protected minPhi = 0.15;
  protected maxPhi = Math.PI / 2.1;
  protected minRadius = 6;
  protected maxRadius = 30;

  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-999, -999);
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
    // Strict mobile fill-rate governor: Cap pixel ratio to 2.0
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

  protected updateCameraOrbit() {
    this.spherical.phi = Math.max(this.minPhi, Math.min(this.maxPhi, this.spherical.phi));
    this.spherical.radius = Math.max(this.minRadius, Math.min(this.maxRadius, this.spherical.radius));

    const x = this.spherical.radius * Math.sin(this.spherical.phi) * Math.sin(this.spherical.theta);
    const y = this.spherical.radius * Math.cos(this.spherical.phi);
    const z = this.spherical.radius * Math.sin(this.spherical.phi) * Math.cos(this.spherical.theta);

    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, 0, 0);
  }

  protected setupLighting() {
    // Ambient light with soft blue-slate tone
    const ambientLight = new THREE.AmbientLight(0x8da4c4, 0.9);
    this.scene.add(ambientLight);

    // Main directional sunlight with soft shadows
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
    dirLight.position.set(8, 16, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 40;
    const d = 10;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    // Subtle cyan rim accent light
    const rimLight = new THREE.PointLight(0x00f0ff, 2, 20);
    rimLight.position.set(-8, 5, -8);
    this.scene.add(rimLight);
  }

  protected setupEventListeners() {
    if (!this.container) return;

    this.container.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.container.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('resize', this.onResizeBound);
  }

  private onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUpBound = (e: PointerEvent) => this.handlePointerUp(e);
  private onWheelBound = (e: WheelEvent) => this.handleWheel(e);
  private onResizeBound = () => this.handleResize();

  protected handlePointerDown(e: PointerEvent) {
    this.updatePointerCoords(e);
    this.isDragging = true;
    this.prevPointerX = e.clientX;
    this.prevPointerY = e.clientY;
    this.onGamePointerDown(e);
  }

  protected handlePointerMove(e: PointerEvent) {
    this.updatePointerCoords(e);
    if (this.isDragging) {
      const deltaX = e.clientX - this.prevPointerX;
      const deltaY = e.clientY - this.prevPointerY;
      this.prevPointerX = e.clientX;
      this.prevPointerY = e.clientY;

      // Orbit camera on drag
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
    this.spherical.radius += e.deltaY * 0.015;
    this.updateCameraOrbit();
  }

  protected handleResize() {
    if (!this.container || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  protected updatePointerCoords(e: PointerEvent) {
    if (!this.container) return;
    const rect = this.container.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const delta = this.clock.getDelta();
    this.update(delta);
    if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public destroy() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }
    if (this.container) {
      this.container.removeEventListener('pointerdown', this.onPointerDownBound);
      window.removeEventListener('pointermove', this.onPointerMoveBound);
      window.removeEventListener('pointerup', this.onPointerUpBound);
      this.container.removeEventListener('wheel', this.onWheelBound);
      window.removeEventListener('resize', this.onResizeBound);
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

  // Abstract methods for each game to implement
  protected abstract setupGame(): void;
  protected abstract update(delta: number): void;
  protected abstract onGamePointerDown(e: PointerEvent): void;
  protected abstract onGamePointerMove(e: PointerEvent): void;
  protected abstract onGamePointerUp(e: PointerEvent): void;
  public abstract reset(): void;
}
