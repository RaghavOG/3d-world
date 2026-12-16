import * as THREE from 'three';

export type LandmarkCategory =
  | 'Medical'
  | 'Education'
  | 'Shopping'
  | 'Dining'
  | 'Civic'
  | 'Transport'
  | 'Finance'
  | 'Entertainment'
  | 'Auto';

export type LandmarkStyle =
  | 'hospital'
  | 'pharmacy'
  | 'school'
  | 'library'
  | 'supermarket'
  | 'mall'
  | 'cafe'
  | 'restaurant'
  | 'police'
  | 'fire'
  | 'fuel'
  | 'bank'
  | 'cinema'
  | 'garage'
  | 'tech';

export interface CityLandmarkDef {
  id: string;
  name: string;
  shortLabel: string;
  category: LandmarkCategory;
  icon: string;
  description: string;
  style: LandmarkStyle;
  x: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
  depth: number;
  primaryColor: number;
  accentColor: number;
}

/**
 * 15 distinct civic & commercial landmark buildings distributed across every district of IRAYA City.
 * Coordinates stay >= 26m away from all straight road axes (-280, -120, +40, +200, +360) and clear
 * of the Grand Ring Boulevard (center 40,40 radius 260 +/- 25m) and Central Plaza (-24..+24).
 */
export const CITY_LANDMARKS: CityLandmarkDef[] = [
  {
    id: 'city-hospital',
    name: 'IRAYA General Hospital',
    shortLabel: 'Hospital',
    category: 'Medical',
    icon: '🏥',
    description: '24/7 emergency trauma center, helipad rooftop, and ambulance dispatch bay.',
    style: 'hospital',
    x: -68,
    z: 10,
    yaw: 0,
    width: 15,
    height: 11,
    depth: 12,
    primaryColor: 0xf8fafc,
    accentColor: 0xef4444,
  },
  {
    id: 'medcare-pharmacy',
    name: 'MedCare 24h Pharmacy',
    shortLabel: 'Pharmacy',
    category: 'Medical',
    icon: '💊',
    description: 'Neighborhood pharmacy and quick-care clinic on West Midtown Boulevard.',
    style: 'pharmacy',
    x: -75,
    z: -154,
    yaw: 0,
    width: 11,
    height: 6,
    depth: 9,
    primaryColor: 0xf1f5f9,
    accentColor: 0x10b981,
  },
  {
    id: 'city-school',
    name: 'IRAYA High School',
    shortLabel: 'School',
    category: 'Education',
    icon: '🏫',
    description: 'Public high school campus with clock bell tower and courtyard entrance.',
    style: 'school',
    x: -162,
    z: 10,
    yaw: Math.PI / 2,
    width: 16,
    height: 8.5,
    depth: 11,
    primaryColor: 0xd97706,
    accentColor: 0xfef3c7,
  },
  {
    id: 'public-library',
    name: 'Grand Public Library',
    shortLabel: 'Library',
    category: 'Education',
    icon: '📚',
    description: 'Classical sandstone civic library with reading terrace and dome skylight.',
    style: 'library',
    x: 108,
    z: 10,
    yaw: 0,
    width: 13,
    height: 8,
    depth: 11,
    primaryColor: 0xe2e8f0,
    accentColor: 0x38bdf8,
  },
  {
    id: 'freshmart-shop',
    name: 'FreshMart Supermarket',
    shortLabel: 'Supermarket',
    category: 'Shopping',
    icon: '🛒',
    description: 'Bright corner grocery market and convenience shop right off Scenic Avenue.',
    style: 'supermarket',
    x: 12,
    z: 152,
    yaw: Math.PI / 2,
    width: 14,
    height: 6.5,
    depth: 11,
    primaryColor: 0xf8fafc,
    accentColor: 0x22c55e,
  },
  {
    id: 'neon-mall',
    name: 'Neon Plaza Shopping Mall',
    shortLabel: 'Mega Mall',
    category: 'Shopping',
    icon: '🏬',
    description: 'Multi-level East Boardwalk retail mall with glowing glass atrium.',
    style: 'mall',
    x: 162,
    z: 148,
    yaw: -Math.PI / 2,
    width: 17,
    height: 11,
    depth: 14,
    primaryColor: 0x1e293b,
    accentColor: 0xe879f9,
  },
  {
    id: 'metro-cafe',
    name: 'Metro Roast Café',
    shortLabel: 'Café',
    category: 'Dining',
    icon: '☕',
    description: 'Street-side artisan coffee shop with outdoor patio umbrellas.',
    style: 'cafe',
    x: -64,
    z: 128,
    yaw: Math.PI / 2,
    width: 10,
    height: 5.5,
    depth: 9,
    primaryColor: 0x78350f,
    accentColor: 0xf59e0b,
  },
  {
    id: 'spice-diner',
    name: 'Spice Garden Diner',
    shortLabel: 'Diner',
    category: 'Dining',
    icon: '🍽️',
    description: 'Harbor Greens restaurant and late-night neon diner.',
    style: 'restaurant',
    x: 108,
    z: 128,
    yaw: -Math.PI / 2,
    width: 12,
    height: 6,
    depth: 10,
    primaryColor: 0x312e81,
    accentColor: 0xfb7185,
  },
  {
    id: 'police-hq',
    name: 'Central Police HQ',
    shortLabel: 'Police HQ',
    category: 'Civic',
    icon: '🚓',
    description: 'IRAYA City precinct headquarters with beacon rooftop and patrol apron.',
    style: 'police',
    x: 68,
    z: -162,
    yaw: -Math.PI / 2,
    width: 14,
    height: 8.5,
    depth: 11,
    primaryColor: 0x1e3a8a,
    accentColor: 0x3b82f6,
  },
  {
    id: 'fire-station',
    name: 'Engine 04 Firehouse',
    shortLabel: 'Fire Station',
    category: 'Civic',
    icon: '🚒',
    description: 'Twin-bay red brick fire station serving the West Industrial quarter.',
    style: 'fire',
    x: -154,
    z: 72,
    yaw: 0,
    width: 14,
    height: 7.5,
    depth: 11,
    primaryColor: 0x991b1b,
    accentColor: 0xfacc15,
  },
  {
    id: 'fuel-station',
    name: 'HyperCharge Fuel & EV',
    shortLabel: 'Fuel & EV',
    category: 'Transport',
    icon: '⛽',
    description: 'High-speed highway petrol and electric supercharger canopy.',
    style: 'fuel',
    x: 14,
    z: 248,
    yaw: Math.PI / 2,
    width: 13,
    height: 5.5,
    depth: 10,
    primaryColor: 0x0f172a,
    accentColor: 0x06b6d4,
  },
  {
    id: 'national-bank',
    name: 'Apex National Bank',
    shortLabel: 'City Bank',
    category: 'Finance',
    icon: '🏦',
    description: 'Marble-columned downtown reserve vault and financial tower.',
    style: 'bank',
    x: 12,
    z: -44,
    yaw: Math.PI / 2,
    width: 13,
    height: 11.5,
    depth: 11,
    primaryColor: 0xcbd5e1,
    accentColor: 0xfbbf24,
  },
  {
    id: 'cinema-imax',
    name: 'Starlight IMAX Cinema',
    shortLabel: 'Cinema',
    category: 'Entertainment',
    icon: '🎬',
    description: 'East District multiplex theater with illuminated neon marquee.',
    style: 'cinema',
    x: 228,
    z: -68,
    yaw: -Math.PI / 2,
    width: 15,
    height: 9,
    depth: 13,
    primaryColor: 0x18181b,
    accentColor: 0xf43f5e,
  },
  {
    id: 'auto-garage',
    name: 'Turbo Customs Garage',
    shortLabel: 'Auto Shop',
    category: 'Auto',
    icon: '🔧',
    description: 'Performance tuning workshop and body shop on East Avenue.',
    style: 'garage',
    x: 228,
    z: 108,
    yaw: -Math.PI / 2,
    width: 14,
    height: 6.5,
    depth: 11,
    primaryColor: 0x27272a,
    accentColor: 0xf97316,
  },
  {
    id: 'tech-hub',
    name: 'Civic Tech & Post Hub',
    shortLabel: 'Tech Hub',
    category: 'Civic',
    icon: '🏢',
    description: 'Outer Ring postal sorting center and municipal innovation tower.',
    style: 'tech',
    x: 228,
    z: 268,
    yaw: -Math.PI / 2,
    width: 15,
    height: 13,
    depth: 12,
    primaryColor: 0x0f172a,
    accentColor: 0x22d3ee,
  },
];

export const GAME_STATION_COORDS: ReadonlyArray<{ id: string; x: number; z: number }> = [
  { id: 'wwe-fighters', x: 0, z: -85 },
  { id: 'tictactoe-3d', x: -75, z: -35 },
  { id: 'connect4-3d', x: 75, z: -35 },
  { id: 'chess-3d', x: -82, z: 72 },
  { id: 'tower-stacker', x: -155, z: -78 },
  { id: 'air-hockey', x: 155, z: -78 },
  { id: 'bowling', x: 155, z: 82 },
  { id: 'pool-8ball', x: -15, z: -155 },
  { id: 'darts-501', x: -18, z: 128 },
  { id: 'mini-golf', x: 112, z: -160 },
  { id: 'table-tennis', x: -160, z: 118 },
];

/** Fast spatial check used by CityGenerator so filler lots never overlap any civic landmark. */
export function isNearCityLandmark(x: number, z: number, radius: number = 22): boolean {
  const r2 = radius * radius;
  for (let i = 0; i < CITY_LANDMARKS.length; i++) {
    const lm = CITY_LANDMARKS[i];
    const dx = x - lm.x;
    const dz = z - lm.z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

/** Fast spatial check so filler buildings/props never overlap any game station venue. */
export function isNearGameStation(x: number, z: number, radius: number = 22): boolean {
  const r2 = radius * radius;
  for (let i = 0; i < GAME_STATION_COORDS.length; i++) {
    const st = GAME_STATION_COORDS[i];
    const dx = x - st.x;
    const dz = z - st.z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

function makeSignBoard(def: CityLandmarkDef): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  const hexAccent = `#${def.accentColor.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 144, 20);
  ctx.fill();

  ctx.strokeStyle = hexAccent;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = hexAccent;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(def.category.toUpperCase(), 256, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px sans-serif';
  ctx.fillText(`${def.icon} ${def.name}`, 256, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(11, def.width * 0.85), 3.1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
}

/** Builds the 3D group for a single civic/commercial landmark building with distinct architectural silhouette. */
export function buildLandmarkMesh(def: CityLandmarkDef): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.yaw;

  const { width: w, height: h, depth: d } = def;
  const wallMat = new THREE.MeshStandardMaterial({
    color: def.primaryColor,
    roughness: 0.6,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.35,
    metalness: 0.4,
    emissive: def.accentColor,
    emissiveIntensity: 0.25,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.8,
    transparent: true,
    opacity: 0.72,
  });

  // Paved plaza pad beneath building
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 5.5, 0.14, d + 5.5), plinthMat);
  pad.position.y = 0.07;
  pad.receiveShadow = true;
  g.add(pad);

  if (def.style === 'fuel') {
    // Open canopy supported by 4 steel pillars + twin fuel islands + booth
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, d), wallMat);
    canopy.position.y = h - 0.45;
    canopy.castShadow = true;
    g.add(canopy);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3), accentMat);
    trim.position.y = h + 0.1;
    g.add(trim);

    const colGeo = new THREE.BoxGeometry(0.65, h - 0.9, 0.65);
    const colPos: [number, number][] = [
      [-w * 0.38, -d * 0.34],
      [w * 0.38, -d * 0.34],
      [-w * 0.38, d * 0.34],
      [w * 0.38, d * 0.34],
    ];
    for (const [cx, cz] of colPos) {
      const col = new THREE.Mesh(colGeo, plinthMat);
      col.position.set(cx, (h - 0.9) / 2, cz);
      col.castShadow = true;
      g.add(col);
    }

    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.2), wallMat);
    kiosk.position.set(0, 1.6, -d * 0.25);
    g.add(kiosk);

    const pumpGeo = new THREE.BoxGeometry(0.9, 1.7, 0.6);
    for (const px of [-2.8, 2.8]) {
      const pump = new THREE.Mesh(pumpGeo, accentMat);
      pump.position.set(px, 0.85, d * 0.15);
      g.add(pump);
    }
  } else {
    // Architectural main structure
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.45, d + 0.6), plinthMat);
    roofCap.position.y = h + 0.22;
    g.add(roofCap);

    const neonBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.75, 0.2, d + 0.75), accentMat);
    neonBand.position.y = h + 0.52;
    g.add(neonBand);

    // Front glass storefront / lobby window
    const winW = Math.max(3.5, w * 0.62);
    const winH = Math.min(3.4, h * 0.45);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.25), glassMat);
    frontGlass.position.set(0, 2.2, d / 2 + 0.05);
    g.add(frontGlass);

    // Front entrance canopy porch
    const porch = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.32, 2.2), plinthMat);
    porch.position.set(0, 4.1, d / 2 + 1.0);
    g.add(porch);

    // Upper window bands for taller multi-story buildings
    if (h >= 7.5) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 1.1, d + 0.16), glassMat);
      strip.position.y = h * 0.68;
      g.add(strip);
    }

    // Distinct silhouette details per building type
    if (def.style === 'hospital') {
      // Glowing rooftop Red Cross + Helipad circle
      const barA = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 1.1), accentMat);
      const barB = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 3.6), accentMat);
      barA.position.set(0, h + 0.75, 0);
      barB.position.set(0, h + 0.75, 0);
      const wallCrossA = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.3), accentMat);
      const wallCrossB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.3), accentMat);
      wallCrossA.position.set(0, h * 0.65, d / 2 + 0.12);
      wallCrossB.position.set(0, h * 0.65, d / 2 + 0.12);
      g.add(barA, barB, wallCrossA, wallCrossB);
    } else if (def.style === 'school') {
      // Brick clock / bell cupola tower
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 3.2), wallMat);
      belfry.position.set(0, h + 1.8, 0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.4, 4), plinthMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(0, h + 4.5, 0);
      g.add(belfry, spire);
    } else if (def.style === 'library') {
      // Classical dome skylight & entrance columns
      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.28, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), accentMat);
      dome.position.y = h + 0.4;
      g.add(dome);
    } else if (def.style === 'police' || def.style === 'fire') {
      // Twin emergency roof beacons
      const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const blueMat = new THREE.MeshBasicMaterial({ color: def.style === 'police' ? 0x3b82f6 : 0xfacc15 });
      const lightL = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 12), redMat);
      const lightR = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.9, 12), blueMat);
      lightL.position.set(-2.4, h + 0.9, d * 0.25);
      lightR.position.set(2.4, h + 0.9, d * 0.25);
      g.add(lightL, lightR);
    } else if (def.style === 'bank') {
      // Four grand front marble pillars
      const pillarGeo = new THREE.CylinderGeometry(0.42, 0.48, h - 1.2, 12);
      for (const px of [-4.5, -2.0, 2.0, 4.5]) {
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(px, (h - 1.2) / 2, d / 2 + 0.8);
        g.add(pillar);
      }
    } else if (def.style === 'cafe') {
      // Outdoor patio tables with warm amber umbrellas
      const umbGeo = new THREE.ConeGeometry(1.4, 0.6, 8);
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8);
      for (const ux of [-3.2, 3.2]) {
        const pole = new THREE.Mesh(poleGeo, plinthMat);
        pole.position.set(ux, 1.1, d / 2 + 2.0);
        const umb = new THREE.Mesh(umbGeo, accentMat);
        umb.position.set(ux, 2.3, d / 2 + 2.0);
        g.add(pole, umb);
      }
    } else if (def.style === 'tech' || def.style === 'mall') {
      // Rooftop spire / antenna mast
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 5.2, 10), accentMat);
      mast.position.set(0, h + 2.8, 0);
      g.add(mast);
    }
  }

  // Front & Rear Overhead Name Billboard
  const board = makeSignBoard(def);
  board.position.set(0, h + 2.2, d / 2 + 0.3);
  g.add(board);

  return g;
}
