import * as THREE from 'three';

/**
 * East Harbor Canal: scenic waterfront channel running North-South along x = 328
 * (clear of the Grand Ring outer edge x = 309, all 15 civic landmarks, and all 11 game hubs).
 * Five steel-and-neon suspension bridges carry the East-West avenues across the water.
 */
export const HARBOR_CANAL = {
  x: 328,
  halfWidth: 12,
  minZ: -360,
  maxZ: 420,
  bridgeZAxes: [-280, -120, 40, 200, 360] as readonly number[],
};

export function isNearHarborCanal(x: number, z: number, margin = 12): boolean {
  if (z < HARBOR_CANAL.minZ - margin || z > HARBOR_CANAL.maxZ + margin) return false;
  return Math.abs(x - HARBOR_CANAL.x) < HARBOR_CANAL.halfWidth + margin;
}

export function buildHarborCanal(): { group: THREE.Group; waterMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const waterMeshes: THREE.Mesh[] = [];
  const length = HARBOR_CANAL.maxZ - HARBOR_CANAL.minZ;
  const centerZ = (HARBOR_CANAL.minZ + HARBOR_CANAL.maxZ) * 0.5;

  // Canal bed + glowing azure water ribbon
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x041e2b, roughness: 0.9 });
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(HARBOR_CANAL.halfWidth * 2, length), bedMat);
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(HARBOR_CANAL.x, 0.012, centerZ);
  group.add(bed);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.65,
    transparent: true,
    opacity: 0.88,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(HARBOR_CANAL.halfWidth * 2 - 0.8, length), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(HARBOR_CANAL.x, 0.018, centerZ);
  group.add(water);
  waterMeshes.push(water);

  // Quay stone embankments & waterfront promenade lamps
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  const promenadeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  for (const side of [-1, 1]) {
    const embX = HARBOR_CANAL.x + side * (HARBOR_CANAL.halfWidth + 0.6);
    const emb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, length), wallMat);
    emb.position.set(embX, 0.3, centerZ);
    emb.receiveShadow = true;
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(3.5, length), promenadeMat);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(embX + side * 2.3, 0.025, centerZ);
    group.add(emb, walk);
  }

  // Boardwalk waterfront lamps along West quay
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8);
  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 10);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 });
  for (let lz = HARBOR_CANAL.minZ + 20; lz <= HARBOR_CANAL.maxZ - 20; lz += 45) {
    if (HARBOR_CANAL.bridgeZAxes.some((bz) => Math.abs(bz - lz) < 16)) continue;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(HARBOR_CANAL.x - HARBOR_CANAL.halfWidth - 2.4, 2.1, lz);
    const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
    bulb.position.set(HARBOR_CANAL.x - HARBOR_CANAL.halfWidth - 2.4, 4.25, lz);
    group.add(pole, bulb);
  }

  // 5 Arched Steel-and-Neon Suspension Bridges carrying E-W avenues across the canal
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.3 });
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.75 });
  const neonCableMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  for (const bz of HARBOR_CANAL.bridgeZAxes) {
    const bridge = new THREE.Group();
    bridge.position.set(HARBOR_CANAL.x, 0, bz);

    // Asphalt deck cleanly spanning the 24m water gap + bank aprons
    const span = HARBOR_CANAL.halfWidth * 2 + 8;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.22, 16), deckMat);
    deck.position.y = -0.04;
    deck.receiveShadow = true;
    const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.26), stripeMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.08;
    bridge.add(deck, centerLine);

    // Edge guard rails & suspension neon towers
    for (const zSide of [-7.6, 7.6]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.9, 0.3), pylonMat);
      rail.position.set(0, 0.5, zSide);
      const neonTop = new THREE.Mesh(new THREE.BoxGeometry(span, 0.1, 0.12), neonCableMat);
      neonTop.position.set(0, 0.98, zSide);
      bridge.add(rail, neonTop);

      for (const tx of [-9.5, 9.5]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.75, 8.2, 0.75), pylonMat);
        tower.position.set(tx, 4.1, zSide);
        tower.castShadow = true;
        bridge.add(tower);
      }

      // Top suspension span beam & neon arch strip
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.45, 0.45), pylonMat);
      archBeam.position.set(0, 8.0, zSide);
      const archNeon = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.12, 0.12), neonCableMat);
      archNeon.position.set(0, 8.26, zSide);
      bridge.add(archBeam, archNeon);
    }

    group.add(bridge);
  }

  return { group, waterMeshes };
}
