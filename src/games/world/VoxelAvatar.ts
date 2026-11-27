import * as THREE from 'three';

export interface VoxelAvatarConfig {
  skinColor?: number;
  shirtColor?: number;
  pantsColor?: number;
  hairColor?: number;
}

export class VoxelAvatar {
  public group: THREE.Group;

  // Body parts
  public headGroup: THREE.Group;
  public torso: THREE.Mesh;
  public leftArmGroup: THREE.Group;
  public rightArmGroup: THREE.Group;
  public leftLegGroup: THREE.Group;
  public rightLegGroup: THREE.Group;

  // Animation variables
  private walkTime = 0;
  private punchTime = 0;
  public isPunching = false;

  constructor(config: VoxelAvatarConfig = {}) {
    this.group = new THREE.Group();

    const skinColor = config.skinColor ?? 0xffdbac; // Tan skin
    const shirtColor = config.shirtColor ?? 0x00f0ff; // Neon cyan hoodie
    const pantsColor = config.pantsColor ?? 0x1e293b; // Dark blue jeans
    const hairColor = config.hairColor ?? 0x3e2723; // Dark brown hair

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.8 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.9 });

    // 1. Torso (0.5 x 0.75 x 0.25)
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.75, 0.25);
    this.torso = new THREE.Mesh(torsoGeo, shirtMat);
    this.torso.position.y = 0.85;
    this.torso.castShadow = true;
    this.torso.receiveShadow = true;
    this.group.add(this.torso);

    // 2. Head (0.5 x 0.5 x 0.5) mounted above torso
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.45, 0);

    const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Hair cap
    const hairGeo = new THREE.BoxGeometry(0.52, 0.2, 0.52);
    const hairMesh = new THREE.Mesh(hairGeo, hairMat);
    hairMesh.position.y = 0.18;
    this.headGroup.add(hairMesh);

    // Eyes (Minecraft pixel style)
    const eyeMatWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeMatPupil = new THREE.MeshBasicMaterial({ color: 0x1d4ed8 });

    const createEye = (x: number) => {
      const white = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.01), eyeMatWhite);
      white.position.set(x, 0, 0.255);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.02), eyeMatPupil);
      pupil.position.set(x + 0.02, 0, 0.256);
      this.headGroup.add(white, pupil);
    };
    createEye(-0.13);
    createEye(0.13);

    this.group.add(this.headGroup);

    // 3. Arms (Pivot at shoulder)
    const armGeo = new THREE.BoxGeometry(0.24, 0.75, 0.24);
    const armMeshLeft = new THREE.Mesh(armGeo, shirtMat);
    armMeshLeft.position.y = -0.32;
    armMeshLeft.castShadow = true;

    this.leftArmGroup = new THREE.Group();
    this.leftArmGroup.position.set(-0.38, 1.2, 0);
    this.leftArmGroup.add(armMeshLeft);
    this.group.add(this.leftArmGroup);

    const armMeshRight = new THREE.Mesh(armGeo, shirtMat);
    armMeshRight.position.y = -0.32;
    armMeshRight.castShadow = true;

    this.rightArmGroup = new THREE.Group();
    this.rightArmGroup.position.set(0.38, 1.2, 0);
    this.rightArmGroup.add(armMeshRight);
    this.group.add(this.rightArmGroup);

    // 4. Legs (Pivot at hip)
    const legGeo = new THREE.BoxGeometry(0.24, 0.75, 0.24);

    const legMeshLeft = new THREE.Mesh(legGeo, pantsMat);
    legMeshLeft.position.y = -0.35;
    legMeshLeft.castShadow = true;

    this.leftLegGroup = new THREE.Group();
    this.leftLegGroup.position.set(-0.13, 0.75, 0);
    this.leftLegGroup.add(legMeshLeft);
    this.group.add(this.leftLegGroup);

    const legMeshRight = new THREE.Mesh(legGeo, pantsMat);
    legMeshRight.position.y = -0.35;
    legMeshRight.castShadow = true;

    this.rightLegGroup = new THREE.Group();
    this.rightLegGroup.position.set(0.13, 0.75, 0);
    this.rightLegGroup.add(legMeshRight);
    this.group.add(this.rightLegGroup);
  }

  public triggerPunch() {
    this.isPunching = true;
    this.punchTime = 0;
  }

  public update(delta: number, isMoving: boolean, isSprinting: boolean, isJumping: boolean) {
    // 1. Walk / Run Leg and Arm swing cycle
    if (isMoving) {
      const frequency = isSprinting ? 14 : 9;
      const amplitude = isSprinting ? 0.95 : 0.65;
      this.walkTime += delta * frequency;

      const angle = Math.sin(this.walkTime) * amplitude;

      this.leftLegGroup.rotation.x = angle;
      this.rightLegGroup.rotation.x = -angle;

      if (!this.isPunching) {
        this.leftArmGroup.rotation.x = -angle;
        this.rightArmGroup.rotation.x = angle;
      }
    } else {
      // Return smoothly to idle
      this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, 0, delta * 10);
      this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0, delta * 10);

      if (!this.isPunching) {
        // Idle gentle breathing sway
        const idleSway = Math.sin(Date.now() * 0.003) * 0.05;
        this.leftArmGroup.rotation.x = idleSway;
        this.rightArmGroup.rotation.x = -idleSway;
      }
    }

    // 2. Jumping Pose
    if (isJumping) {
      this.leftLegGroup.rotation.x = -0.4;
      this.rightLegGroup.rotation.x = 0.4;
      if (!this.isPunching) {
        this.leftArmGroup.rotation.x = -1.2;
        this.rightArmGroup.rotation.x = -1.2;
      }
    }

    // 3. Punch Animation
    if (this.isPunching) {
      this.punchTime += delta * 18;
      // Quick jab forward and return
      const punchProgress = Math.sin(this.punchTime);
      this.rightArmGroup.rotation.x = -Math.PI / 2 * punchProgress;

      if (this.punchTime >= Math.PI) {
        this.isPunching = false;
        this.punchTime = 0;
        this.rightArmGroup.rotation.x = 0;
      }
    }
  }
}
