import * as THREE from 'three';

export class VoxelVehicle {
  public group: THREE.Group;
  public chassis: THREE.Mesh;
  public wheels: THREE.Mesh[] = [];
  public frontWheelsGroup: THREE.Group[] = [];
  public headlights: THREE.SpotLight[] = [];

  // Vehicle Physics State
  public speed = 0;
  public maxSpeed = 26.0;
  public reverseMaxSpeed = -9.0;
  public acceleration = 18.0;
  public brakeForce = 32.0;
  public friction = 4.5;
  public steerAngle = 0;
  public maxSteerAngle = 0.55; // Radians
  public steerSpeed = 3.5;

  constructor(color: number = 0x00f0ff) {
    this.group = new THREE.Group();

    // 1. Lower Chassis
    const chassisGeo = new THREE.BoxGeometry(2.1, 0.45, 4.4);
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.2,
      metalness: 0.85,
    });
    this.chassis = new THREE.Mesh(chassisGeo, bodyMat);
    this.chassis.position.y = 0.55;
    this.chassis.castShadow = true;
    this.chassis.receiveShadow = true;
    this.group.add(this.chassis);

    // 2. Cabin & Windshield
    const cabinGeo = new THREE.BoxGeometry(1.7, 0.45, 2.2);
    const cabin = new THREE.Mesh(cabinGeo, bodyMat);
    cabin.position.set(0, 0.95, -0.2);
    cabin.castShadow = true;
    this.group.add(cabin);

    // Glass windshield
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.1,
      metalness: 0.9,
    });
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.4, 0.8), glassMat);
    windshield.position.set(0, 0.95, 0.85);
    this.group.add(windshield);

    // Rear Spoiler
    const spoilerWing = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.08, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    spoilerWing.position.set(0, 1.25, -2.0);
    this.group.add(spoilerWing);

    // 3. Headlights & Taillights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

    const createLight = (x: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.05), mat);
      mesh.position.set(x, 0.6, z);
      this.group.add(mesh);
    };

    createLight(-0.7, 2.21, headMat);
    createLight(0.7, 2.21, headMat);
    createLight(-0.7, -2.21, tailMat);
    createLight(0.7, -2.21, tailMat);

    // 4. Wheels with Hubcaps
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 20);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 });

    const wheelOffsets = [
      { x: -1.05, z: 1.4, isFront: true },
      { x: 1.05, z: 1.4, isFront: true },
      { x: -1.05, z: -1.4, isFront: false },
      { x: 1.05, z: -1.4, isFront: false },
    ];

    wheelOffsets.forEach((pos) => {
      const wheelMount = new THREE.Group();
      wheelMount.position.set(pos.x, 0.42, pos.z);

      const wheelMesh = new THREE.Mesh(wheelGeo, wheelMat);
      wheelMesh.rotation.z = Math.PI / 2;
      wheelMesh.castShadow = true;
      wheelMount.add(wheelMesh);

      // Hubcap
      const hubMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12), hubMat);
      hubMesh.rotation.z = Math.PI / 2;
      wheelMount.add(hubMesh);

      this.group.add(wheelMount);
      this.wheels.push(wheelMesh);

      if (pos.isFront) {
        this.frontWheelsGroup.push(wheelMount);
      }
    });
  }

  public update(
    delta: number,
    throttle: number, // 1 for forward, -1 for reverse, 0 for coast
    steer: number,    // -1 left, 1 right, 0 straight
    handbrake: boolean
  ) {
    // 1. Acceleration / Braking
    if (throttle > 0) {
      this.speed = Math.min(this.maxSpeed, this.speed + this.acceleration * delta);
    } else if (throttle < 0) {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - this.brakeForce * delta);
      } else {
        this.speed = Math.max(this.reverseMaxSpeed, this.speed - this.acceleration * 0.7 * delta);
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
      this.speed *= Math.max(0, 1 - 6.0 * delta);
    }

    // 2. Steering with auto-recentering
    if (steer !== 0) {
      this.steerAngle = THREE.MathUtils.lerp(
        this.steerAngle,
        -steer * this.maxSteerAngle,
        delta * this.steerSpeed
      );
    } else {
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, delta * 6.0);
    }

    // Turn front wheels visually
    this.frontWheelsGroup.forEach((fg) => {
      fg.rotation.y = this.steerAngle;
    });

    // 3. Movement and Car Rotation
    if (Math.abs(this.speed) > 0.1) {
      // Rotate vehicle heading when moving
      const turnRate = (this.speed / this.maxSpeed) * this.steerAngle * 1.8;
      this.group.rotation.y += turnRate * delta;

      // Move along forward vector
      const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(
        THREE.Object3D.DEFAULT_UP,
        this.group.rotation.y
      );
      this.group.position.addScaledVector(forward, this.speed * delta);

      // Rotate wheel meshes
      const wheelCircumference = Math.PI * 0.84;
      const wheelRot = (this.speed * delta / wheelCircumference) * Math.PI * 2;
      this.wheels.forEach((w) => {
        w.rotation.x += wheelRot;
      });

      // Subtle chassis roll during turns
      this.chassis.rotation.z = -this.steerAngle * (this.speed / this.maxSpeed) * 0.12;
    } else {
      this.chassis.rotation.z = 0;
    }
  }
}
