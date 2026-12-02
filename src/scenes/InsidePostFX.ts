// Pendar (bloom) opsional untuk perangkat kuat. Dimuat dinamis: bila gagal (offline/CDN), game
// tetap jalan tanpa efek. Vignette sengaja lewat CSS (#vignette di index.html) agar murah di semua perangkat.
import * as THREE from "three";
import { urlParam } from "./UrlFlags";

type Sizable = { setSize(w: number, h: number): void };
type Composer = {
  render(): void;
  setSize(w: number, h: number): void;
  dispose(): void;
  passes: { dispose?: () => void }[];
};

/** Bloom hanya untuk pointer halus (desktop/laptop); layar sentuh memakai sprite cahaya murah. ?fx=off mematikannya. */
export const postFxWanted = (): boolean => urlParam("fx") !== "off" && matchMedia("(pointer: fine)").matches;

export class InsidePostFX {
  private done = false;

  private constructor(private composer: Composer, private bloom: Sizable, private target: THREE.WebGLRenderTarget) {}

  static async create(
    renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number,
  ): Promise<InsidePostFX | null> {
    try {
      const base = "three/examples/jsm/postprocessing/";
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import(/* @vite-ignore */ base + "EffectComposer.js"),
        import(/* @vite-ignore */ base + "RenderPass.js"),
        import(/* @vite-ignore */ base + "UnrealBloomPass.js"),
        import(/* @vite-ignore */ base + "OutputPass.js"),
      ]);
      const pr = renderer.getPixelRatio();
      const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 }); // MSAA tetap hidup
      const composer = new EffectComposer(renderer, target);
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, camera));
      // pendar halus: lampu sorot, lampu belakang truk, neon terowongan
      const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.42, 0.75, 0.65);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      return new InsidePostFX(composer as Composer, bloom, target);
    } catch (err) {
      console.warn("PostFX dilewati:", err);
      return null;
    }
  }

  setSize(w: number, h: number): void {
    if (this.done) return;
    this.composer.setSize(w, h);
    this.bloom.setSize(w / 2, h / 2);
  }

  render(): void {
    if (!this.done) this.composer.render();
  }

  /** Lepas semua pass dan render target. Idempoten. */
  dispose(): void {
    if (this.done) return;
    this.done = true;
    for (const p of this.composer.passes) p.dispose?.();
    this.composer.dispose();
    this.target.dispose();
  }
}
