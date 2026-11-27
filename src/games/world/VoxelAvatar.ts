import * as THREE from 'three';

export interface VoxelAvatarConfig {
  skinColor?: number;
  hoodieColor?: number;
  pantsColor?: number;
  hairColor?: number;
  headphoneColor?: number;
}

export class VoxelAvatar {
  public group: THREE.Group;

  // Body parts
  public headGroup: THREE.Group;
  public headMesh: THREE.Mesh;
  public torsoGroup: THREE.Group;
  public torsoMesh: THREE.Mesh;
  public leftArmGroup: THREE.Group;
  public rightArmGroup: THREE.Group;
  public leftLegGroup: THREE.Group;
  public rightLegGroup: THREE.Group;

  // Animation variables
  private walkTime = 0;
  private punchTime = 0;
  public isPunching = false;
  public isSitting = false;

  constructor(config: VoxelAvatarConfig = {}) {
    this.group = new THREE.Group();

    const skinColor = config.skinColor ?? 0xffdbac;
    const hoodieColor = config.hoodieColor ?? 0x00f0ff; // Cyber cyan hoodie
    const pantsColor = config.pantsColor ?? 0x1e293b;  // Dark denim
    const hairColor = config.hairColor ?? 0x332211;   // Espresso brown
    const headphoneColor = config.headphoneColor ?? 0xf43f5e; // Crimson headphones

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.7 });
    const hoodieMat = new THREE.MeshStandardMaterial({ color: hoodieColor, roughness: 0.5, metalness: 0.1 });
    const darkAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.9 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const headphoneMat = new THREE.MeshStandardMaterial({ color: headphoneColor, roughness: 0.3, metalness: 0.6 });
    const glowingCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

    // 1. Torso
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.85, 0);

    const torsoGeo = new THREE.BoxGeometry(0.52, 0.75, 0.28);
    this.torsoMesh = new THREE.Mesh(torsoGeo, hoodieMat);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Hoodie kangaroo pocket
    const pocketGeo = new THREE.BoxGeometry(0.38, 0.22, 0.05);
    const pocket = new THREE.Mesh(pocketGeo, darkAccentMat);
    pocket.position.set(0, -0.15, 0.145);
    this.torsoGroup.add(pocket);

    this.group.add(this.torsoGroup);

    // 2. Head with detailed face, hair, and cyber headphones
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.48, 0);

    const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    this.headMesh = new THREE.Mesh(headGeo, skinMat);
    this.headMesh.castShadow = true;
    this.headGroup.add(this.headMesh);

    // Hair layers (top cap + bangs)
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.54), hairMat);
    hairTop.position.y = 0.2;
    const hairBangs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.15), hairMat);
    hairBangs.position.set(0, 0.18, 0.22);
    this.headGroup.add(hairTop, hairBangs);

    // Eyes (Expressive pixel eyes with white, iris, pupil)
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x000000 });

    const createEye = (x: number) => {
      const white = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.01), eyeWhiteMat);
      white.position.set(x, 0.02, 0.255);
      const iris = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.015), irisMat);
      iris.position.set(x + 0.015, 0.02, 0.256);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.02), pupilMat);
      pupil.position.set(x + 0.025, 0.02, 0.257);
      this.headGroup.add(white, iris, pupil);
    };
    createEye(-0.13);
    createEye(0.13);

    // Cyber Headphones
    const bandGeo = new THREE.BoxGeometry(0.56, 0.06, 0.14);
    const band = new THREE.Mesh(bandGeo, headphoneMat);
    band.position.set(0, 0.26, 0);

    const earCupGeo = new THREE.BoxGeometry(0.1, 0.22, 0.2);
    const leftCup = new THREE.Mesh(earCupGeo, headphoneMat);
    leftCup.position.set(-0.28, 0.04, 0);

    const leftGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.12), glowingCyanMat);
    leftGlow.position.set(-0.33, 0.04, 0);

    const rightCup = new THREE.Mesh(earCupGeo, headphoneMat);
    rightCup.position.set(0.28, 0.04, 0);

    const rightGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.12), glowingCyanMat);
    rightGlow.position.set(0.33, 0.04, 0);

    this.headGroup.add(band, leftCup, leftGlow, rightCup, rightGlow);
    this.group.add(this.headGroup);

    // 3. Left & Right Arms
    const armGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);

    // Left Arm
    this.leftArmGroup = new THREE.Group();
    this.leftArmGroup.position.set(-0.4, 1.2, 0);

    const leftArmMesh = new THREE.Mesh(armGeo, hoodieMat);
    leftArmMesh.position.y = -0.32;
    leftArmMesh.castShadow = true;

    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), skinMat);
    leftHand.position.y = -0.66;
    this.leftArmGroup.add(leftArmMesh, leftHand);
    this.group.add(this.leftArmGroup);

    // Right Arm
    this.rightArmGroup = new THREE.Group();
    this.rightArmGroup.position.set(0.4, 1.2, 0);

    const rightArmMesh = new THREE.Mesh(armGeo, hoodieMat);
    rightArmMesh.position.y = -0.32;
    rightArmMesh.castShadow = true;

    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), skinMat);
    rightHand.position.y = -0.66;
    this.rightArmGroup.add(rightArmMesh, rightHand);
    this.group.add(this.rightArmGroup);

    // 4. Left & Right Legs with Detailed Shoes
    const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);

    // Left Leg
    this.leftLegGroup = new THREE.Group();
    this.leftLegGroup.position.set(-0.13, 0.74, 0);

    const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    leftLegMesh.position.y = -0.32;
    leftLegMesh.castShadow = true;

    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.32), shoeMat);
    leftShoe.position.set(0, -0.68, 0.04);
    this.leftLegGroup.add(leftLegMesh, leftShoe);
    this.group.add(this.leftLegGroup);

    // Right Leg
    this.rightLegGroup = new THREE.Group();
    this.rightLegGroup.position.set(0.13, 0.74, 0);

    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rightLegMesh.position.y = -0.32;
    rightLegMesh.castShadow = true;

    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.32), shoeMat);
    rightShoe.position.set(0, -0.68, 0.04);
    this.rightLegGroup.add(rightLegMesh, rightShoe);
    this.group.add(this.rightLegGroup);
  }

  public triggerPunch() {
    this.isPunching = true;
    this.punchTime = 0;
  }

  public setSittingPose(sitting: boolean) {
    this.isSitting = sitting;
    if (sitting) {
      // Bent legs at 90 degrees
      this.leftLegGroup.rotation.x = -Math.PI / 2;
      this.rightLegGroup.rotation.x = -Math.PI / 2;
      // Hands resting forward on steering wheel
      this.leftArmGroup.rotation.x = -Math.PI / 3;
      this.rightArmGroup.rotation.x = -Math.PI / 3;
      this.group.position.y = 0.2;
    } else {
      this.leftLegGroup.rotation.x = 0;
      this.rightLegGroup.rotation.x = 0;
      this.leftArmGroup.rotation.x = 0;
      this.rightArmGroup.rotation.x = 0;
      this.group.position.y = 0;
    }
  }

  public update(delta: number, isMoving: boolean, isSprinting: boolean, isJumping: boolean) {
    if (this.isSitting) return;

    // Sprint forward body tilt
    const targetTilt = isSprinting && isMoving ? 0.18 : 0;
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetTilt, delta * 8);

    // 1. Walk / Sprint Cycle
    if (isMoving) {
      const frequency = isSprinting ? 15 : 9.5;
      const amplitude = isSprinting ? 1.05 : 0.7;
      this.walkTime += delta * frequency;

      const angle = Math.sin(this.walkTime) * amplitude;

      this.leftLegGroup.rotation.x = angle;
      this.rightLegGroup.rotation.x = -angle;

      if (!this.isPunching) {
        this.leftArmGroup.rotation.x = -angle * 0.85;
        this.rightArmGroup.rotation.x = angle * 0.85;
      }

      // Subtle vertical bob
      this.headGroup.position.y = 1.48 + Math.abs(Math.sin(this.walkTime * 2)) * 0.04;
    } else {
      // Idle Breathing Sway
      this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, 0, delta * 10);
      this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0, delta * 10);

      const breathing = Math.sin(Date.now() * 0.0035);
      this.torsoGroup.position.y = 0.85 + breathing * 0.015;
      this.headGroup.position.y = 1.48 + breathing * 0.02;

      if (!this.isPunching) {
        this.leftArmGroup.rotation.x = breathing * 0.06;
        this.rightArmGroup.rotation.x = -breathing * 0.06;
      }
    }

    // 2. Jump pose
    if (isJumping) {
      this.leftLegGroup.rotation.x = -0.55;
      this.rightLegGroup.rotation.x = 0.45;
      if (!this.isPunching) {
        this.leftArmGroup.rotation.x = -1.4;
        this.rightArmGroup.rotation.x = -1.4;
      }
    }

    // 3. Punch animation
    if (this.isPunching) {
      this.punchTime += delta * 20;
      const progress = Math.sin(this.punchTime);
      this.rightArmGroup.rotation.x = (-Math.PI / 2) * progress;

      if (this.punchTime >= Math.PI) {
        this.isPunching = false;
        this.punchTime = 0;
        this.rightArmGroup.rotation.x = 0;
      }
    }
  }
}
