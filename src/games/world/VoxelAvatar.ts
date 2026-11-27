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

  // Animation timers & states
  private walkTime = 0;
  private punchTime = 0;
  private kickTime = 0;
  private hitStunTime = 0;
  private finisherTime = 0;

  public isPunching = false;
  public isKicking = false;
  public isGuarding = false;
  public isHitStunned = false;
  public isExecutingFinisher = false;
  public isSitting = false;

  constructor(config: VoxelAvatarConfig = {}) {
    this.group = new THREE.Group();

    const skinColor = config.skinColor ?? 0xffdbac;
    const hoodieColor = config.hoodieColor ?? 0x00f0ff;
    const pantsColor = config.pantsColor ?? 0x1e293b;
    const hairColor = config.hairColor ?? 0x332211;
    const headphoneColor = config.headphoneColor ?? 0xf43f5e;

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

    // Kangaroo pocket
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

    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.54), hairMat);
    hairTop.position.y = 0.2;
    const hairBangs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.15), hairMat);
    hairBangs.position.set(0, 0.18, 0.22);
    this.headGroup.add(hairTop, hairBangs);

    // Expressive Eyes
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

    // 4. Left & Right Legs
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

  // --- COMBAT ACTIONS TRIGGER ---

  public triggerPunch() {
    this.isPunching = true;
    this.punchTime = 0;
    this.isKicking = false;
  }

  public triggerKick() {
    this.isKicking = true;
    this.kickTime = 0;
    this.isPunching = false;
  }

  public setGuarding(guarding: boolean) {
    this.isGuarding = guarding;
  }

  public triggerHitStun() {
    this.isHitStunned = true;
    this.hitStunTime = 0;
  }

  public triggerFinisherAnimation() {
    this.isExecutingFinisher = true;
    this.finisherTime = 0;
  }

  public setSittingPose(sitting: boolean) {
    this.isSitting = sitting;
    if (sitting) {
      this.leftLegGroup.rotation.set(-Math.PI / 2, 0, 0);
      this.rightLegGroup.rotation.set(-Math.PI / 2, 0, 0);
      this.leftArmGroup.rotation.set(-Math.PI / 3, 0, 0);
      this.rightArmGroup.rotation.set(-Math.PI / 3, 0, 0);
      this.torsoGroup.rotation.set(0, 0, 0);
      this.torsoGroup.position.set(0, 0.85, 0);
      this.headGroup.rotation.set(0, 0, 0);
      this.headGroup.position.set(0, 1.48, 0);
      this.group.position.y = 0.2;
    } else {
      this.walkTime = 0;
      this.leftLegGroup.rotation.set(0, 0, 0);
      this.rightLegGroup.rotation.set(0, 0, 0);
      this.leftArmGroup.rotation.set(0, 0, 0);
      this.rightArmGroup.rotation.set(0, 0, 0);
      this.torsoGroup.rotation.set(0, 0, 0);
      this.torsoGroup.position.set(0, 0.85, 0);
      this.headGroup.rotation.set(0, 0, 0);
      this.headGroup.position.set(0, 1.48, 0);
      this.group.position.y = 0;
      this.isHitStunned = false;
      this.isPunching = false;
      this.isKicking = false;
      this.isGuarding = false;
      this.isExecutingFinisher = false;
    }
  }

  public update(delta: number, isMoving: boolean, isSprinting: boolean, isJumping: boolean) {
    if (this.isSitting) return;

    // 1. COMBAT ANIMATION: HIT STUN
    if (this.isHitStunned) {
      this.hitStunTime += delta * 14;
      const stunProg = Math.sin(this.hitStunTime);
      this.headGroup.rotation.x = -0.4 * stunProg;
      this.torsoGroup.rotation.x = -0.3 * stunProg;
      this.leftArmGroup.rotation.x = 0.6 * stunProg;
      this.rightArmGroup.rotation.x = 0.6 * stunProg;

      if (this.hitStunTime >= Math.PI) {
        this.isHitStunned = false;
        this.hitStunTime = 0;
        this.headGroup.rotation.x = 0;
        this.torsoGroup.rotation.x = 0;
      }
      return;
    }

    // 2. COMBAT ANIMATION: PUNCH (Fast Jab / Cross with Torso Lunge)
    if (this.isPunching) {
      this.punchTime += delta * 15; // Snappy punch speed
      const prog = Math.sin(this.punchTime);

      // Right arm punches forward straight & extends towards +Z
      this.rightArmGroup.rotation.x = -Math.PI / 1.7 * prog;
      this.rightArmGroup.rotation.z = -0.2 * prog;
      this.rightArmGroup.position.z = prog * 0.35;

      // Torso lunges forward and twists into the punch
      this.torsoGroup.position.z = prog * 0.22;
      this.torsoGroup.rotation.y = -0.4 * prog;
      this.headGroup.position.z = prog * 0.2;
      this.headGroup.rotation.y = 0.25 * prog; // Head stays focused on opponent

      // Left arm holds tight high boxing guard
      this.leftArmGroup.rotation.x = -Math.PI / 2.3 * prog;
      this.leftArmGroup.rotation.z = 0.35 * prog;

      if (this.punchTime >= Math.PI) {
        this.isPunching = false;
        this.punchTime = 0;
        this.rightArmGroup.rotation.set(0, 0, 0);
        this.rightArmGroup.position.z = 0;
        this.leftArmGroup.rotation.set(0, 0, 0);
        this.torsoGroup.rotation.set(0, 0, 0);
        this.torsoGroup.position.z = 0;
        this.headGroup.rotation.set(0, 0, 0);
        this.headGroup.position.z = 0;
      }
      return;
    }

    // 3. COMBAT ANIMATION: HEAVY KICK (Dropkick / High Roundhouse Kick)
    if (this.isKicking) {
      this.kickTime += delta * 11; // Powerful heavy kick
      const prog = Math.sin(this.kickTime);

      // Right leg snaps high up in the air & extends forward towards +Z!
      this.rightLegGroup.rotation.x = -Math.PI / 1.55 * prog;
      this.rightLegGroup.rotation.z = 0.25 * prog;
      this.rightLegGroup.position.z = prog * 0.45;

      // Body lunges forward and leans dynamically
      this.torsoGroup.position.z = prog * 0.2;
      this.torsoGroup.rotation.x = -0.3 * prog;
      this.torsoGroup.rotation.y = 0.25 * prog;

      // Arms flare out dynamically for wrestling balance
      this.leftArmGroup.rotation.z = -0.85 * prog;
      this.leftArmGroup.rotation.x = -0.45 * prog;
      this.rightArmGroup.rotation.z = 0.85 * prog;
      this.rightArmGroup.rotation.x = -0.45 * prog;

      if (this.kickTime >= Math.PI) {
        this.isKicking = false;
        this.kickTime = 0;
        this.rightLegGroup.rotation.set(0, 0, 0);
        this.rightLegGroup.position.z = 0;
        this.torsoGroup.rotation.set(0, 0, 0);
        this.torsoGroup.position.z = 0;
        this.leftArmGroup.rotation.set(0, 0, 0);
        this.rightArmGroup.rotation.set(0, 0, 0);
      }
      return;
    }

    // 4. COMBAT ANIMATION: DEFENSIVE GUARD / SHIELD
    if (this.isGuarding) {
      // Both arms crossed defensively in front of face
      this.leftArmGroup.rotation.x = -Math.PI / 2.1;
      this.leftArmGroup.rotation.z = 0.45;
      this.rightArmGroup.rotation.x = -Math.PI / 2.1;
      this.rightArmGroup.rotation.z = -0.45;
      this.torsoGroup.rotation.x = 0.15; // Crouched guard
      return;
    }

    // 5. COMBAT ANIMATION: WWE FINISHER SLAM
    if (this.isExecutingFinisher) {
      this.finisherTime += delta * 8;
      const prog = Math.sin(this.finisherTime);

      // Arms raised high above head
      this.leftArmGroup.rotation.x = -Math.PI * 0.9 * prog;
      this.rightArmGroup.rotation.x = -Math.PI * 0.9 * prog;
      this.torsoGroup.position.y = 0.85 + prog * 0.4;

      if (this.finisherTime >= Math.PI) {
        this.isExecutingFinisher = false;
        this.finisherTime = 0;
        this.leftArmGroup.rotation.set(0, 0, 0);
        this.rightArmGroup.rotation.set(0, 0, 0);
        this.torsoGroup.position.y = 0.85;
      }
      return;
    }

    // 6. STANDARD LOCOMOTION (Walk, Sprint, Jump, Idle)
    const targetTilt = isSprinting && isMoving ? 0.18 : 0;
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetTilt, delta * 8);

    if (isJumping) {
      if (isMoving) {
        // Dynamic running jump: forward leap with staggered legs and raised arms
        this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, -0.65, delta * 12);
        this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0.55, delta * 12);
        this.leftArmGroup.rotation.x = THREE.MathUtils.lerp(this.leftArmGroup.rotation.x, -1.2, delta * 12);
        this.rightArmGroup.rotation.x = THREE.MathUtils.lerp(this.rightArmGroup.rotation.x, -1.2, delta * 12);
      } else {
        // Vertical jump tuck
        this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, -0.55, delta * 12);
        this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0.45, delta * 12);
        this.leftArmGroup.rotation.x = THREE.MathUtils.lerp(this.leftArmGroup.rotation.x, -1.4, delta * 12);
        this.rightArmGroup.rotation.x = THREE.MathUtils.lerp(this.rightArmGroup.rotation.x, -1.4, delta * 12);
      }
    } else if (isMoving) {
      const frequency = isSprinting ? 15 : 9.5;
      const amplitude = isSprinting ? 1.05 : 0.7;
      this.walkTime += delta * frequency;

      const angle = Math.sin(this.walkTime) * amplitude;

      this.leftLegGroup.rotation.x = angle;
      this.rightLegGroup.rotation.x = -angle;
      this.leftArmGroup.rotation.x = -angle * 0.85;
      this.rightArmGroup.rotation.x = angle * 0.85;

      this.headGroup.position.y = 1.48 + Math.abs(Math.sin(this.walkTime * 2)) * 0.04;
    } else {
      this.leftLegGroup.rotation.x = THREE.MathUtils.lerp(this.leftLegGroup.rotation.x, 0, delta * 10);
      this.rightLegGroup.rotation.x = THREE.MathUtils.lerp(this.rightLegGroup.rotation.x, 0, delta * 10);

      const breathing = Math.sin(Date.now() * 0.0035);
      this.torsoGroup.position.y = 0.85 + breathing * 0.015;
      this.headGroup.position.y = 1.48 + breathing * 0.02;
      this.leftArmGroup.rotation.x = breathing * 0.06;
      this.rightArmGroup.rotation.x = -breathing * 0.06;
    }
  }
}
