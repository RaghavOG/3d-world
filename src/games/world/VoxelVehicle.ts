import * as THREE from 'three';

export class VoxelVehicle {
  public group: THREE.Group;
  public proceduralBody: THREE.Group;
  public chassis: THREE.Mesh;
  public wheels: THREE.Mesh[] = [];
  public frontWheelsGroup: THREE.Group[] = [];
  public wheelMounts: THREE.Group[] = [];
  public leftHeadlightSpot!: THREE.SpotLight;
  public rightHeadlightSpot!: THREE.SpotLight;
  public customModel: THREE.Group | null = null;

  // Physics tuning
  public speed = 0;
  public maxSpeed = 28.0;
  public reverseMaxSpeed = -10.0;
  public acceleration = 24.0;
  public brakeForce = 36.0;
  public friction = 5.0;
  public steerAngle = 0;
  public maxSteerAngle = 0.6;
  public steerSpeed = 6.0;

  constructor(color: number = 0x00f0ff) {
    this.group = new THREE.Group();
    this.proceduralBody = new THREE.Group();
    this.group.add(this.proceduralBody);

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

    // Spotlight Beams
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
   * Mount a realistic Kenney GLB vehicle model onto this physics controller
   */
  public setCustomModel(model: THREE.Group) {
    if (this.customModel) {
      this.group.remove(this.customModel);
    }

    this.customModel = model;

    // Hide procedural body meshes & wheels so they don't clip with the realistic GLB
    this.proceduralBody.visible = false;
    this.wheelMounts.forEach((wm) => {
      wm.visible = false;
    });

    // Scale and orient the Kenney car model (Kenney vehicles point -Z, so rotate to face +Z)
    this.customModel.scale.set(1.4, 1.4, 1.4);
    this.customModel.rotation.y = Math.PI;
    this.customModel.position.set(0, 0, 0);

    this.group.add(this.customModel);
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

      // Subtle chassis roll during turns
      const roll = -this.steerAngle * (this.speed / this.maxSpeed) * 0.14;
      this.chassis.rotation.z = roll;
      if (this.customModel) {
        this.customModel.rotation.z = roll;
      }
    } else {
      this.chassis.rotation.z = 0;
      if (this.customModel) {
        this.customModel.rotation.z = 0;
      }
    }
  }
}
