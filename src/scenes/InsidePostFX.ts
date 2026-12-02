// Pendar (bloom) opsional untuk perangkat kuat. Dimuat dinamis: bila gagal, game
// tetap jalan tanpa efek. Vignette sengaja lewat CSS (#vignette di index.html) agar murah di semua perangkat.
import * as THREE from "three";

type Sizable = { setSize(w: number, h: number): void };

/** Bloom hanya untuk pointer halus (desktop/laptop); layar sentuh memakai sprite cahaya murah. */
export const postFxWanted = (): boolean => matchMedia("(pointer: fine)").matches;

export class InsidePostFX {
  private constructor(private composer: { render(): void; setSize(w: number, h: number): void }, private bloom: Sizable) {}

  static async create(
    renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number,
  ): Promise<InsidePostFX | null> {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import("three/examples/jsm/postprocessing/EffectComposer.js"),
        import("three/examples/jsm/postprocessing/RenderPass.js"),
        import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
        import("three/examples/jsm/postprocessing/OutputPass.js"),
      ]);
      const pr = renderer.getPixelRatio();
      const target = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)), {
        type: THREE.HalfFloatType,
        samples: 4,
      }); // MSAA tetap hidup
      const composer = new EffectComposer(renderer, target);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, camera));
      // pendar halus: lampu sorot, lampu belakang truk, neon terowongan
      const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.42, 0.75, 0.65);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      return new InsidePostFX(composer, bloom);
    } catch (err) {
      console.warn("PostFX dilewati:", err);
      return null;
    }
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
    this.bloom.setSize(w / 2, h / 2);
  }

  render(): void {
    this.composer.render();
  }
}
