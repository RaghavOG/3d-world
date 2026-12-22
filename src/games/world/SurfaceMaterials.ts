import * as THREE from 'three';

/**
 * Procedural surface detail for roads, sidewalks and building walls.
 *
 * Every texture is painted once on a canvas at startup (0 KB of downloads) and
 * sampled in WORLD space by a small shader patch, so it works on merged chunk
 * geometry, rotated ring segments and Kenney atlas-UV buildings alike.
 *
 * `surfaceUniforms.uWet` (0..1) turns asphalt into wet road: darker albedo,
 * low roughness and near-mirror puddles that reflect the night environment map.
 */

export const surfaceUniforms = {
  uWet: { value: 0 },
};

const SIZE = 512;

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Draw `fn` at the 9 wrap offsets so the canvas tiles seamlessly. */
function wrapDraw(size: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || py + r < 0 || px - r > size || py - r > size) continue;
      fn(px, py);
    }
  }
}

/** Tileable value noise sampled on a lattice of `cells` cells per side. */
function tileNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const h = (i: number, j: number) =>
    hash(((i % cells) + cells) % cells * 57 + (((j % cells) + cells) % cells) * 131 + seed);
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);
  const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * sx;
  const b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace; // data texture: channels are masks, not colours
  t.needsUpdate = true;
  return t;
}

/**
 * Asphalt: R = albedo detail (aggregate grain, cracks, patches, oil),
 * G = large soft blotches used as the puddle mask.
 */
function paintAsphalt(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(SIZE);
  const img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const fbm =
        tileNoise(u, v, 8, 1) * 0.5 + tileNoise(u, v, 32, 2) * 0.3 + tileNoise(u, v, 128, 3) * 0.2;
      const speck = hash(x * 1.31 + y * 913.7);
      let r = 0.42 + (fbm - 0.5) * 0.35 + (speck - 0.5) * 0.32;
      if (speck > 0.985) r += 0.35; // bright aggregate stones
      if (speck < 0.02) r -= 0.2;
      const puddle = tileNoise(u, v, 4, 7) * 0.65 + tileNoise(u, v, 12, 9) * 0.35;
      const i = (y * SIZE + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r * 255));
      img.data[i + 1] = puddle * 255;
      img.data[i + 2] = 0;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Oil stains and repaired patches (R only, keep puddle mask intact)
  ctx.globalCompositeOperation = 'multiply';
  for (let k = 0; k < 14; k++) {
    const x = hash(k * 3.1) * SIZE;
    const y = hash(k * 7.7) * SIZE;
    const r = 18 + hash(k * 1.9) * 46;
    const dark = Math.floor(150 + hash(k * 5.3) * 80);
    wrapDraw(SIZE, x, y, r, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgb(${dark},255,255)`);
      g.addColorStop(1, 'rgb(255,255,255)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // Hairline cracks
  ctx.strokeStyle = 'rgb(90,255,255)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 9; k++) {
    let x = hash(k * 11.3) * SIZE;
    let y = hash(k * 4.9) * SIZE;
    let a = hash(k * 2.2) * Math.PI * 2;
    const steps = 20 + Math.floor(hash(k * 6.6) * 30);
    for (let s = 0; s < steps; s++) {
      const nx = x + Math.cos(a) * 5;
      const ny = y + Math.sin(a) * 5;
      const fx = x;
      const fy = y;
      wrapDraw(SIZE, fx, fy, 8, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + (nx - fx), py + (ny - fy));
        ctx.stroke();
      });
      x = nx;
      y = ny;
      a += (hash(k * 100 + s) - 0.5) * 1.1;
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/** Sidewalk pavers: R = albedo (per-slab tone, dark joints, grain). 4x4 slabs per tile. */
function paintPavers(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const img = ctx.createImageData(S, S);
  const slab = S / 4;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const sx = Math.floor(x / slab);
      const sy = Math.floor(y / slab);
      const lx = x % slab;
      const ly = y % slab;
      const joint = lx < 2 || ly < 2;
      const tone = 0.55 + (hash(sx * 17 + sy * 59) - 0.5) * 0.18;
      const grain = (hash(x * 3.7 + y * 271.3) - 0.5) * 0.14 + (tileNoise(x / S, y / S, 16, 4) - 0.5) * 0.12;
      const r = joint ? 0.22 : tone + grain;
      const i = (y * S + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r * 255));
      img.data[i + 1] = joint ? 255 : 0; // joint mask (rough)
      img.data[i + 2] = 0;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Concrete / plaster: R = grain, G = vertical rain-streak mask. */
function paintConcrete(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = makeCanvas(S);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const grain =
        0.5 + (tileNoise(u, v, 16, 21) - 0.5) * 0.45 + (hash(x * 7.1 + y * 131.9) - 0.5) * 0.25;
      // streaks: noise stretched vertically (few cells across x, many along y)
      const streak = Math.pow(tileNoise(u, v * 0.125, 24, 33), 3) * (0.6 + tileNoise(u, v, 4, 44) * 0.4);
      const i = (y * S + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, grain * 255));
      img.data[i + 1] = Math.min(255, streak * 255 * 1.6);
      img.data[i + 2] = 0;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

let asphaltTex: THREE.CanvasTexture | null = null;
let paverTex: THREE.CanvasTexture | null = null;
let concreteTex: THREE.CanvasTexture | null = null;

function textures() {
  if (!asphaltTex && typeof document !== 'undefined') {
    asphaltTex = toTexture(paintAsphalt());
    paverTex = toTexture(paintPavers());
    concreteTex = toTexture(paintConcrete());
  }
  return { asphaltTex, paverTex, concreteTex };
}

type SurfaceKind = 'asphalt' | 'pavers' | 'wall';

const FRAG_ALBEDO: Record<SurfaceKind, string> = {
  asphalt: /* glsl */ `
    vec4 sd = texture2D(uSurfDetail, vSurfPos.xz * uSurfScale);
    vec4 sdBig = texture2D(uSurfDetail, vSurfPos.xz * uSurfScale * 0.173 + vec2(0.37, 0.71));
    float sGrain = sd.r;
    float sPuddle = smoothstep(0.55, 0.68, sdBig.g * 0.75 + sd.g * 0.25) * uWet;
    diffuseColor.rgb *= mix(0.45, 1.6, sGrain) * mix(0.8, 1.15, sdBig.r);
    diffuseColor.rgb *= mix(1.0, 0.5, uWet * 0.7 + sPuddle * 0.3);
  `,
  pavers: /* glsl */ `
    vec4 sd = texture2D(uSurfDetail, vSurfPos.xz * uSurfScale);
    float sGrain = sd.r;
    float sPuddle = 0.0;
    diffuseColor.rgb *= mix(0.5, 1.5, sGrain);
    diffuseColor.rgb *= mix(1.0, 0.65, uWet);
  `,
  wall: /* glsl */ `
    vec3 sN = abs(vSurfNrm);
    vec2 sUv = sN.y > 0.7 ? vSurfPos.xz : (sN.x > sN.z ? vSurfPos.zy : vSurfPos.xy);
    vec4 sd = texture2D(uSurfDetail, sUv * uSurfScale);
    float sGrain = sd.r;
    float sPuddle = 0.0;
    float sGrime = mix(0.68, 1.0, smoothstep(0.1, 3.0, vSurfPos.y));
    diffuseColor.rgb *= mix(0.84, 1.12, sGrain) * mix(1.0, 0.78, sd.g * (1.0 - sN.y)) * sGrime;
  `,
};

const FRAG_ROUGH: Record<SurfaceKind, string> = {
  asphalt: /* glsl */ `
    roughnessFactor = clamp(roughnessFactor * mix(0.85, 1.12, sGrain), 0.0, 1.0);
    roughnessFactor = mix(roughnessFactor, 0.36, uWet);
    roughnessFactor = mix(roughnessFactor, 0.05, sPuddle);
  `,
  pavers: /* glsl */ `
    roughnessFactor = clamp(roughnessFactor + (sd.g - 0.5) * 0.15, 0.0, 1.0);
    roughnessFactor = mix(roughnessFactor, 0.35, uWet * (1.0 - sd.g));
  `,
  wall: /* glsl */ `
    roughnessFactor = clamp(roughnessFactor + (sGrain - 0.5) * 0.2, 0.0, 1.0);
  `,
};

/**
 * Patch a MeshStandardMaterial with world-space procedural detail.
 * `scale` is texture repeats per metre (1/6 = one tile every 6 m).
 */
export function applySurface<T extends THREE.MeshStandardMaterial>(mat: T, kind: SurfaceKind, scale: number): T {
  const { asphaltTex, paverTex, concreteTex } = textures();
  const tex = kind === 'asphalt' ? asphaltTex : kind === 'pavers' ? paverTex : concreteTex;
  if (!tex) return mat; // SSR / no DOM

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSurfDetail = { value: tex };
    shader.uniforms.uSurfScale = { value: scale };
    shader.uniforms.uWet = surfaceUniforms.uWet;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurfPos;\nvarying vec3 vSurfNrm;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vSurfPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSurfNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uSurfDetail;
        uniform float uSurfScale;
        uniform float uWet;
        varying vec3 vSurfPos;
        varying vec3 vSurfNrm;`
      )
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_ALBEDO[kind]}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${FRAG_ROUGH[kind]}`);
  };
  mat.customProgramCacheKey = () => `surface-${kind}`;
  mat.needsUpdate = true;
  return mat;
}

/** Asphalt base material shared by grid roads and the ring road. */
export function createAsphaltMaterial(): THREE.MeshStandardMaterial {
  return applySurface(
    new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.88, metalness: 0.0 }),
    'asphalt',
    1 / 7
  );
}

export function createSidewalkMaterial(): THREE.MeshStandardMaterial {
  return applySurface(
    new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.8, metalness: 0.0 }),
    'pavers',
    1 / 6
  );
}

/**
 * Night environment for reflections: a dark sky ringed by city light (sodium
 * street lamps, neon signs, lit windows). Wet roads and car paint reflect this
 * at night instead of the grey studio room used by day.
 */
export function createNightCityEnvironment(): THREE.Scene {
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x070b16, side: THREE.BackSide })
  );
  scene.add(sky);

  // Faint skyglow band near the horizon
  const glow = new THREE.Mesh(
    new THREE.CylinderGeometry(48, 48, 10, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3b2a4a).multiplyScalar(1.2), side: THREE.BackSide })
  );
  glow.position.y = 3;
  scene.add(glow);

  const palette = [0xffa94d, 0xffb86b, 0x00e5ff, 0xff3d9a, 0xffd166, 0x7c5cff, 0xfff1d6];
  const geo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 90; i++) {
    const col = new THREE.Color(palette[Math.floor(hash(i * 3.3) * palette.length)]);
    col.multiplyScalar(2 + hash(i * 9.1) * 5); // HDR so they survive PMREM blur
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    const a = hash(i * 1.7) * Math.PI * 2;
    const elev = -0.05 + hash(i * 5.9) * 0.35; // mostly at street level / just above horizon
    const r = 44;
    m.position.set(Math.cos(a) * r * Math.cos(elev), Math.sin(elev) * r + 2, Math.sin(a) * r * Math.cos(elev));
    m.lookAt(0, m.position.y, 0);
    const w = 1 + hash(i * 2.9) * 4;
    m.scale.set(w, 0.6 + hash(i * 4.4) * 2.5, 1);
    scene.add(m);
  }
  // Moon
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 16, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdbe7ff).multiplyScalar(6) })
  );
  moon.position.set(-25, 30, -20);
  scene.add(moon);
  return scene;
}
