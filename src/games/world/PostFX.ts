import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * "High" quality cinematic pipeline (opt-in: costs ~2-4 ms/frame on a desktop GPU).
 *
 *  RenderPass -> GTAO (ambient occlusion: contact shadows where walls meet the ground,
 *  under cars, in corners) -> UnrealBloom (neon, headlights, sun glow) -> OutputPass
 *  (tone mapping + sRGB, since the composer renders to linear float targets).
 *
 * Plus a physically based atmospheric Sky that replaces the flat background colour,
 * driven by the same sun position as the day/night cycle.
 */
export class PostFX {
  public enabled = false;
  private composer: EffectComposer;
  private gtao: GTAOPass;
  private bloom: UnrealBloomPass;
  private sky: Sky;
  private savedBackground: THREE.Color | THREE.Texture | null = null;
  private sunDir = new THREE.Vector3();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera
  ) {
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.gtao = new GTAOPass(scene, camera, size.x, size.y);
    this.gtao.blendIntensity = 0.85;
    this.gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: 12 });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.composer.addPass(this.gtao);

    // Half resolution bloom: visually identical for glow, 4x cheaper
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.5, 0.88);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.sky = new Sky();
    // Must fit inside camera.far (420): box corner = 0.5*450*sqrt(3) ~ 390 m. The shader is
    // direction-based so its size does not change the look. Drawn first, no depth write,
    // so everything else always renders on top of it.
    this.sky.scale.setScalar(450);
    this.sky.renderOrder = -1;
    this.sky.material.depthWrite = false;
    this.sky.frustumCulled = false;
    const u = this.sky.material.uniforms;
    u.turbidity.value = 2;
    u.rayleigh.value = 0.9;
    u.mieCoefficient.value = 0.005;
    u.mieDirectionalG.value = 0.8;
    this.sky.visible = false;
    scene.add(this.sky);
  }

  public setEnabled(on: boolean) {
    if (on === this.enabled) return;
    this.enabled = on;
    this.sky.visible = on;
    if (on) {
      this.savedBackground = this.scene.background as THREE.Color | null;
      this.scene.background = null; // the Sky mesh draws the background
    } else {
      this.scene.background = this.savedBackground;
    }
  }

  /** Called from the day/night cycle with the sun's world-space direction (from origin). */
  public updateSun(sunPos: THREE.Vector3, isNight: boolean) {
    this.sunDir.copy(sunPos).normalize();
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    // Night: stronger bloom so neon/headlights glow; day: subtle
    // The HDR sky is far brighter than 1.0, so a low daytime threshold blooms the whole
    // horizon into white haze. Day: only true highlights; night: neon and lamps glow.
    this.bloom.strength = isNight ? 0.9 : 0.18;
    this.bloom.threshold = isNight ? 0.6 : 2.5;
    // The sky shader's night is pitch black; keep the starfield/moon visible over it
    this.sky.visible = this.enabled && !isNight;
    if (this.enabled) this.scene.background = isNight ? this.savedBackground : null;
  }

  /** Keep the sky centred on the camera so it never clips at the far plane. */
  public render() {
    this.sky.position.copy(this.camera.position);
    this.composer.render();
  }

  public setSize(w: number, h: number) {
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.bloom.resolution.set(w / 2, h / 2);
  }

  public dispose() {
    this.composer.dispose();
    this.gtao.dispose();
    this.bloom.dispose();
    this.scene.remove(this.sky);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
  }
}
