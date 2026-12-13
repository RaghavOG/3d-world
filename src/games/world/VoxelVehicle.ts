import * as THREE from 'three';

export class VoxelVehicle {
  public group: THREE.Group;
  public proceduralBody: THREE.Group;
  public chassis: THREE.Mesh | null = null;
  public wheels: THREE.Mesh[] = [];
  public frontWheelsGroup: THREE.Group[] = [];
  public wheelMounts: THREE.Group[] = [];
  public leftHeadlightSpot: THREE.SpotLight | null = null;
  public rightHeadlightSpot: THREE.SpotLight | null = null;
  public customModel: THREE.Group | null = null;
  private static modelFitCache = new Map<string, { scale: number; offsetX: number; offsetY: number; offsetZ: number }>();

  // Authentic Roadster Body & Wheel Groups
  public roadsterGroup: THREE.Group | null = null;
  public roadsterWheels: THREE.Group[] = [];
  public roadsterFrontWheels: THREE.Group[] = [];
  public taillightMaterials: THREE.MeshStandardMaterial[] = [];
  private doorPivot: THREE.Group;
  private doorMesh: THREE.Mesh;

  // Drift Tire Smoke Particle System
  private smokeParticles: { mesh: THREE.Mesh; life: number; maxLife: number; velocity: THREE.Vector3 }[] = [];
  private smokeGroup: THREE.Group;
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;

  // High-Speed Racing Cruising Tracers & Nitro Exhaust Flames + Underglow
  private tracerLeft!: THREE.Mesh;
  private tracerRight!: THREE.Mesh;
  private tracerMat!: THREE.MeshBasicMaterial;
  private underglowMesh!: THREE.Mesh;
  private underglowMat!: THREE.MeshBasicMaterial;
  private nitroFlames: THREE.Mesh[] = [];
  public currentAccentTint: number | null = null;
  private policeRedMat: THREE.MeshBasicMaterial | null = null;
  private policeBlueMat: THREE.MeshBasicMaterial | null = null;
  private lightbarTimer = 0;

  // Physics tuning
  public speed = 0;
  public maxSpeed = 52.0; // Fast cruising up to ~187 km/h
  public reverseMaxSpeed = -12.0;
  public acceleration = 38.0;
  public brakeForce = 48.0;
  public friction = 4.5;
  public steerAngle = 0;
  public maxSteerAngle = 0.65;
  public steerSpeed = 7.0;

  constructor(color: number = 0x00f0ff, opts: { enableSpotLights?: boolean; skipProcedural?: boolean } = {}) {
    const enableSpotLights = opts.enableSpotLights ?? false;
    const skipProcedural = opts.skipProcedural ?? false;
    this.group = new THREE.Group();
    this.proceduralBody = new THREE.Group();
    this.group.add(this.proceduralBody);

    // Particle Group for Tire Smoke
    this.smokeGroup = new THREE.Group();
    this.group.add(this.smokeGroup);
    this.smokeGeo = new THREE.SphereGeometry(0.22, 6, 6);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    // High Speed Streak Tracers
    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const tracerGeo = new THREE.PlaneGeometry(0.08, 3.2);
    this.tracerLeft = new THREE.Mesh(tracerGeo, this.tracerMat);
    this.tracerLeft.rotation.x = -Math.PI / 2;
    this.tracerLeft.position.set(-0.85, 0.45, -2.6);

    this.tracerRight = new THREE.Mesh(tracerGeo, this.tracerMat);
    this.tracerRight.rotation.x = -Math.PI / 2;
    this.tracerRight.position.set(0.85, 0.45, -2.6);

    this.group.add(this.tracerLeft, this.tracerRight);

    // Subtle ground neon underglow halo (MeshBasicMaterial: zero lighting cost!)
    this.underglowMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.underglowMesh = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.95, 24), this.underglowMat);
    this.underglowMesh.rotation.x = -Math.PI / 2;
    this.underglowMesh.scale.set(1.0, 1.7, 1.0);
    this.underglowMesh.position.set(0, 0.035, 0);
    this.group.add(this.underglowMesh);

    // Twin Nitro Exhaust Jet Cones (visible during Shift boost)
    const flameGeo = new THREE.ConeGeometry(0.14, 0.85, 8);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const leftFlame = new THREE.Mesh(flameGeo, flameMat);
    leftFlame.position.set(-0.52, 0.36, -2.55);
    leftFlame.visible = false;
    const rightFlame = new THREE.Mesh(flameGeo, flameMat);
    rightFlame.position.set(0.52, 0.36, -2.55);
    rightFlame.visible = false;
    this.nitroFlames.push(leftFlame, rightFlame);
    this.group.add(leftFlame, rightFlame);

    // Driver-side swinging door panel (hinged at front pillar, revealed during hijack/entry)
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(-0.98, 0.62, 0.65);
    this.doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.52, 1.15),
      new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.8 })
    );
    this.doorMesh.position.set(0, 0, -0.57);
    this.doorPivot.add(this.doorMesh);
    this.doorPivot.visible = false;
    this.group.add(this.doorPivot);

    if (skipProcedural) {
      this.proceduralBody.visible = false;
      return;
    }

    // 1. Sleek Sportscar Body
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.2,
      metalness: 0.85,
    });
    const darkAccentMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.7,
    });

    // Lower Chassis (2.2 x 0.45 x 4.6)
    const chassisGeo = new THREE.BoxGeometry(2.2, 0.45, 4.6);
    this.chassis = new THREE.Mesh(chassisGeo, bodyMat);
    this.chassis.position.y = 0.55;
    this.chassis.castShadow = true;
    this.chassis.receiveShadow = true;
    this.proceduralBody.add(this.chassis);

    // Aerodynamic Hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 1.8), bodyMat);
    hood.position.set(0, 0.76, 1.1);
    this.proceduralBody.add(hood);

    // Open Top Cockpit (Recessed interior so avatar sits inside cleanly)
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const cockpitFloor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.8), interiorMat);
    cockpitFloor.position.set(0, 0.6, -0.4);
    this.proceduralBody.add(cockpitFloor);

    // Windshield frame & tinted glass
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      roughness: 0.1,
      metalness: 0.9,
      transparent: true,
      opacity: 0.45,
    });
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 0.1), glassMat);
    windshield.position.set(0, 1.05, 0.45);
    windshield.rotation.x = -0.35;
    this.proceduralBody.add(windshield);

    // Cyber Rear Spoiler
    const spoilerStrut1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), darkAccentMat);
    spoilerStrut1.position.set(-0.7, 1.0, -2.1);
    const spoilerStrut2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), darkAccentMat);
    spoilerStrut2.position.set(0.7, 1.0, -2.1);

    const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.45), darkAccentMat);
    spoilerWing.position.set(0, 1.25, -2.1);
    this.proceduralBody.add(spoilerStrut1, spoilerStrut2, spoilerWing);

    // Dual Exhaust Pipes
    const exhaustMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.9 });
    const pipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 12), exhaustMat);
    pipe1.rotation.x = Math.PI / 2;
    pipe1.position.set(-0.5, 0.4, -2.35);

    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 12), exhaustMat);
    pipe2.rotation.x = Math.PI / 2;
    pipe2.position.set(0.5, 0.4, -2.35);
    this.proceduralBody.add(pipe1, pipe2);

    // Headlight Meshes & Real Three.js Spotlights casting light on the road ahead!
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const leftHead = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.05), headMat);
    leftHead.position.set(-0.75, 0.65, 2.31);

    const rightHead = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.05), headMat);
    rightHead.position.set(0.75, 0.65, 2.31);
    this.proceduralBody.add(leftHead, rightHead);

    // Spotlight Beams (only created on primary car so runtime hijacking/spawning never triggers global WebGL shader recompiles)
    if (enableSpotLights) {
      this.leftHeadlightSpot = new THREE.SpotLight(0xffffff, 4, 35, Math.PI / 6, 0.4);
      this.leftHeadlightSpot.position.set(-0.75, 0.7, 2.4);
      const leftTarget = new THREE.Object3D();
      leftTarget.position.set(-0.75, 0, 18);
      this.group.add(this.leftHeadlightSpot, leftTarget);
      this.leftHeadlightSpot.target = leftTarget;

      this.rightHeadlightSpot = new THREE.SpotLight(0xffffff, 4, 35, Math.PI / 6, 0.4);
      this.rightHeadlightSpot.position.set(0.75, 0.7, 2.4);
      const rightTarget = new THREE.Object3D();
      rightTarget.position.set(0.75, 0, 18);
      this.group.add(this.rightHeadlightSpot, rightTarget);
      this.rightHeadlightSpot.target = rightTarget;
    }

    // Glowing Neon Taillights
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.05), tailMat);
    tailBar.position.set(0, 0.65, -2.31);
    this.proceduralBody.add(tailBar);

    // Wheels with Hubcaps
    const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.38, 20);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 });

    const wheelOffsets = [
      { x: -1.1, z: 1.45, isFront: true },
      { x: 1.1, z: 1.45, isFront: true },
      { x: -1.1, z: -1.45, isFront: false },
      { x: 1.1, z: -1.45, isFront: false },
    ];

    wheelOffsets.forEach((pos) => {
      const wheelMount = new THREE.Group();
      wheelMount.position.set(pos.x, 0.44, pos.z);

      const wheelMesh = new THREE.Mesh(wheelGeo, wheelMat);
      wheelMesh.rotation.z = Math.PI / 2;
      wheelMesh.castShadow = true;
      wheelMount.add(wheelMesh);

      const hubMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.39, 12), hubMat);
      hubMesh.rotation.z = Math.PI / 2;
      wheelMount.add(hubMesh);

      this.group.add(wheelMount);
      this.wheelMounts.push(wheelMount);
      this.wheels.push(wheelMesh);

      if (pos.isFront) {
        this.frontWheelsGroup.push(wheelMount);
      }
    });
  }

  /**
   * Updates wheel spin and steering visuals when physics is driven externally (e.g. by Rapier)
   */
  public updateWheelVisuals(delta: number, speed: number, steerAngle: number) {
    if (this.roadsterWheels.length > 0) {
      const wheelRot = (speed / 0.35) * delta;
      this.roadsterWheels.forEach((spinGroup) => {
        spinGroup.rotation.x += wheelRot;
      });
      this.roadsterFrontWheels.forEach((mount) => {
        mount.rotation.y = steerAngle;
      });
    } else {
      const wheelRot = (speed / 0.44) * delta;
      this.wheels.forEach((w) => {
        w.rotation.x += wheelRot;
      });
      this.frontWheelsGroup.forEach((fg) => {
        fg.rotation.y = steerAngle;
      });
    }
  }

  /**
   * Mounts a flashing red/blue pursuit roof lightbar (used on Interceptor patrol unit)
   */
  public attachPoliceLightbar() {
    if (this.policeRedMat) return;
    const bar = new THREE.Group();
    bar.position.set(0, 1.56, -0.15);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.1, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 })
    );
    this.policeRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.policeBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const leftPod = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.26), this.policeRedMat);
    leftPod.position.x = -0.32;
    const rightPod = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.26), this.policeBlueMat);
    rightPod.position.x = 0.32;
    bar.add(housing, leftPod, rightPod);
    this.group.add(bar);
  }

  /**
   * Updates nitro jet flames, neon underglow pulse, and police siren lightbars
   */
  public updateVisualEffects(delta: number, isBoosting: boolean) {
    for (const flame of this.nitroFlames) {
      flame.visible = isBoosting;
      if (isBoosting) {
        const flicker = 0.85 + Math.random() * 0.55;
        flame.scale.set(1, 1, flicker);
      }
    }
    const targetGlow = isBoosting ? 0.58 : Math.abs(this.speed) > 10 ? 0.36 : 0.22;
    this.underglowMat.opacity += (targetGlow - this.underglowMat.opacity) * Math.min(1, delta * 8);

    if (this.policeRedMat && this.policeBlueMat) {
      this.lightbarTimer += delta * 9.0;
      const flip = Math.sin(this.lightbarTimer) > 0;
      this.policeRedMat.color.setHex(flip ? 0xff1e42 : 0x450a0a);
      this.policeBlueMat.color.setHex(flip ? 0x0c2444 : 0x00f0ff);
    }
  }

  /**
   * Mount authentic slowroads Roadster chassis & 4 alloy wheels
   */
  public setRoadsterModel(body: THREE.Group, wheelModel: THREE.Group) {
    if (this.roadsterGroup) {
      this.group.remove(this.roadsterGroup);
    }
    if (this.customModel) {
      this.group.remove(this.customModel);
      this.customModel = null;
    }

    this.proceduralBody.visible = false;
    this.wheelMounts.forEach((wm) => {
      wm.visible = false;
    });

    this.roadsterGroup = new THREE.Group();

    // Scale and attach Roadster chassis (centered at 0, 0, 0)
    const bodyClone = body.clone(true);
    bodyClone.scale.set(1.0, 1.0, 1.0);
    bodyClone.position.set(0, 0.16, 0);

    // Save taillight materials for dynamic brake lighting
    this.taillightMaterials = [];
    bodyClone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const name = mesh.name.toLowerCase();
        if (name.includes('rearlight') || name.includes('redlight')) {
          if (mesh.material) {
            this.taillightMaterials.push(mesh.material as THREE.MeshStandardMaterial);
          }
        }
      }
    });

    this.roadsterGroup.add(bodyClone);

    // Position the 4 wheels aligned with roadster.obj fender arches: front z=+1.41, rear z=-1.51
    this.roadsterWheels = [];
    this.roadsterFrontWheels = [];

    const wheelOffsets = [
      { x: -0.81, z: 1.41, isFront: true, isLeft: true },
      { x: 0.81, z: 1.41, isFront: true, isLeft: false },
      { x: -0.81, z: -1.51, isFront: false, isLeft: true },
      { x: 0.81, z: -1.51, isFront: false, isLeft: false },
    ];

    wheelOffsets.forEach((pos) => {
      const wheelMount = new THREE.Group();
      wheelMount.position.set(pos.x, 0.34, pos.z);

      // Inner spin group rotates around X for rolling
      const spinGroup = new THREE.Group();
      wheelMount.add(spinGroup);

      const wheelMesh = wheelModel.clone(true);
      wheelMesh.scale.set(1.0, 1.0, 1.0);
      // Rim outside face (+Z) points to -X for left side, +X for right side
      wheelMesh.rotation.y = pos.isLeft ? -Math.PI / 2 : Math.PI / 2;
      spinGroup.add(wheelMesh);

      this.roadsterGroup!.add(wheelMount);
      this.roadsterWheels.push(spinGroup); // spins with speed around X
      if (pos.isFront) {
        this.roadsterFrontWheels.push(wheelMount); // steers with steerAngle around Y
      }
    });

    this.group.add(this.roadsterGroup);
  }

  /**
   * Mount a realistic Kenney GLB vehicle model onto this physics controller
   */
  public setCustomModel(model: THREE.Group, targetLength: number = 4.4, cacheKey?: string) {
    if (this.roadsterGroup) return; // Keep high-fidelity roadster if already mounted
    if (this.customModel) {
      this.group.remove(this.customModel);
    }

    this.customModel = model;

    // Hide procedural body meshes & wheels so they don't clip with the realistic GLB
    this.proceduralBody.visible = false;
    this.wheelMounts.forEach((wm) => {
      wm.visible = false;
    });

    // Kenney vehicles point -Z: rotate to face +Z, normalise length and sit the tyres on the ground
    this.customModel.rotation.set(0, Math.PI, 0);
    const key = cacheKey ? `${cacheKey}:${targetLength}` : null;
    const cached = key ? VoxelVehicle.modelFitCache.get(key) : undefined;
    if (cached) {
      this.customModel.scale.set(cached.scale, cached.scale, cached.scale);
      this.customModel.position.set(cached.offsetX, cached.offsetY, cached.offsetZ);
    } else {
      this.customModel.scale.set(1, 1, 1);
      this.customModel.position.set(0, 0, 0);
      this.customModel.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.customModel);
      const size = box.getSize(new THREE.Vector3());
      const k = size.z > 0.01 ? targetLength / size.z : 1.4;
      this.customModel.scale.set(k, k, k);
      this.customModel.updateMatrixWorld(true);
      const fitted = new THREE.Box3().setFromObject(this.customModel);
      const center = fitted.getCenter(new THREE.Vector3());
      this.customModel.position.set(-center.x, -fitted.min.y, -center.z);
      if (key) {
        VoxelVehicle.modelFitCache.set(key, {
          scale: k,
          offsetX: -center.x,
          offsetY: -fitted.min.y,
          offsetZ: -center.z,
        });
      }
    }

    this.group.add(this.customModel);
  }

  /** Applies a metallic tint to primary paint panels + matches neon underglow & tracers */
  public applyAccentTint(tintColor: number) {
    this.currentAccentTint = tintColor;
    this.underglowMat.color.setHex(tintColor);
    this.tracerMat.color.setHex(tintColor);

    if (this.chassis) {
      const cMat = (this.chassis.material as THREE.MeshStandardMaterial).clone();
      cMat.color.setHex(tintColor);
      this.chassis.material = cMat;
    }

    if (!this.customModel) return;
    this.customModel.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh || !m.material) return;
      if (!m.userData.baseColorHex) {
        const orig = m.material as THREE.MeshStandardMaterial;
        if (orig.color) m.userData.baseColorHex = orig.color.getHex();
        m.material = orig.clone();
      }
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.color && typeof m.userData.baseColorHex === 'number') {
        mat.color.setHex(m.userData.baseColorHex).lerp(new THREE.Color(tintColor), 0.52);
      }
    });
  }

  /**
   * Updates tire smoke particle emitter during active power drifting
   */
  public updateDriftSmoke(delta: number, isDrifting: boolean) {
    // 1. Spawn smoke puff when actively drifting
    if (isDrifting && Math.abs(this.speed) > 4.5 && this.smokeParticles.length < 32) {
      const spawnPuff = (offsetSide: number) => {
        const puff = new THREE.Mesh(this.smokeGeo, this.smokeMat.clone());
        puff.position.set(
          offsetSide * 0.78 + (Math.random() - 0.5) * 0.25,
          0.12,
          -1.4 + (Math.random() - 0.5) * 0.3
        );
        const scale = 0.5 + Math.random() * 0.5;
        puff.scale.set(scale, scale, scale);
        this.smokeGroup.add(puff);

        this.smokeParticles.push({
          mesh: puff,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.35,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 1.5,
            0.6 + Math.random() * 0.8,
            -Math.sign(this.speed || 1) * (2.0 + Math.random() * 3.0)
          ),
        });
      };

      spawnPuff(-1);
      spawnPuff(1);
    }

    // 2. Animate and remove aged smoke puffs
    for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
      const p = this.smokeParticles[i];
      p.life += delta;
      p.mesh.position.addScaledVector(p.velocity, delta);
      p.mesh.scale.addScalar(delta * 2.2);

      const progress = p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 * (1 - progress));

      if (p.life >= p.maxLife) {
        this.smokeGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.smokeParticles.splice(i, 1);
      }
    }

    // 3. High-Speed Racing Cruising Tracers (Speed streak lines trailing behind)
    const isHighSpeed = Math.abs(this.speed) > 22.0;
    const targetOpacity = isHighSpeed ? Math.min(0.85, (Math.abs(this.speed) - 22.0) / 20.0) : 0;
    this.tracerMat.opacity = THREE.MathUtils.lerp(this.tracerMat.opacity, targetOpacity, delta * 8.0);
    if (this.tracerMat.opacity > 0.05) {
      const stretch = 1.0 + (Math.abs(this.speed) / this.maxSpeed) * 2.5;
      this.tracerLeft.scale.set(1, stretch, 1);
      this.tracerRight.scale.set(1, stretch, 1);
    }
  }

  /**
   * Dynamically flare rear brake lights when slowing down or in reverse
   */
  public setDoorOpen(ratio: number) {
    const clamped = Math.max(0, Math.min(1, ratio));
    this.doorPivot.visible = clamped > 0.02;
    // Swing driver-side door outward (-Y rotation pivots -Z door edge outward toward -X)
    this.doorPivot.rotation.y = -clamped * 1.25;
  }

  public setBrakingState(isBraking: boolean) {
    const intensity = isBraking ? 3.5 : 1.4;
    this.taillightMaterials.forEach((mat) => {
      mat.emissiveIntensity = intensity;
    });
  }

  public update(delta: number, throttle: number, steer: number, handbrake: boolean) {
    // 1. Throttle / Acceleration / Braking
    if (throttle > 0) {
      this.speed = Math.min(this.maxSpeed, this.speed + this.acceleration * delta);
    } else if (throttle < 0) {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - this.brakeForce * delta);
      } else {
        this.speed = Math.max(this.reverseMaxSpeed, this.speed - this.acceleration * 0.8 * delta);
      }
    } else {
      // Natural rolling friction
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - this.friction * delta);
      } else if (this.speed < 0) {
        this.speed = Math.min(0, this.speed + this.friction * delta);
      }
    }

    if (handbrake) {
      this.speed *= Math.max(0, 1 - 7.0 * delta);
    }

    // 2. Smooth Steering
    if (steer !== 0) {
      this.steerAngle = THREE.MathUtils.lerp(
        this.steerAngle,
        -steer * this.maxSteerAngle,
        delta * this.steerSpeed
      );
    } else {
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, delta * 8.0);
    }

    // Turn front wheels visually if visible
    this.frontWheelsGroup.forEach((fg) => {
      fg.rotation.y = this.steerAngle;
    });
    this.roadsterFrontWheels.forEach((fg) => {
      fg.rotation.y = this.steerAngle;
    });

    // 3. Move along orientation vector
    if (Math.abs(this.speed) > 0.1) {
      const turnRate = (this.speed / this.maxSpeed) * this.steerAngle * 2.2;
      this.group.rotation.y += turnRate * delta;

      const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
        THREE.Object3D.DEFAULT_UP,
        this.group.rotation.y
      );
      this.group.position.addScaledVector(forward, this.speed * delta);

      // Rotate wheel meshes
      const wheelCircumference = Math.PI * 0.88;
      const wheelRot = (this.speed * delta / wheelCircumference) * Math.PI * 2;
      this.wheels.forEach((w) => {
        w.rotation.x += wheelRot;
      });
      this.roadsterWheels.forEach((w) => {
        w.rotation.x += wheelRot;
      });

      // Subtle chassis roll during turns
      const roll = -this.steerAngle * (this.speed / this.maxSpeed) * 0.14;
      if (this.chassis) this.chassis.rotation.z = roll;
      if (this.customModel) {
        this.customModel.rotation.z = roll;
      }
      if (this.roadsterGroup) {
        this.roadsterGroup.rotation.z = roll;
      }
    } else {
      if (this.chassis) this.chassis.rotation.z = 0;
      if (this.customModel) {
        this.customModel.rotation.z = 0;
      }
      if (this.roadsterGroup) {
        this.roadsterGroup.rotation.z = 0;
      }
    }

    this.updateDriftSmoke(delta, handbrake && Math.abs(this.speed) > 4.5);
    this.setBrakingState(throttle < 0 || handbrake);
  }
}
