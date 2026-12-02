// Hujan: 2-3 plane bertekstur goresan yang bergulir (pengganti 1500 LineSegments).
// Tidak ada partikel dan tidak ada acak per frame, jadi tidak berkedip. Tekstur bermipmap agar goresan tipis tidak bergemerlap.
import * as THREE from "three";
import { RAIN_TUNE as T, type RainLayerSpec } from "../levels/fxTune";
import type { LevelData } from "../levels/LevelSchema";
import { lowTier, rainStreakTexture } from "./FxKit";

type SegLook = { x0: number; x1: number; look?: { rainDensity?: number } };
type Layer = {
  spec: RainLayerSpec; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; tex: THREE.CanvasTexture; ax: number; ay: number;
};

export class RainLayers {
  private layers: Layer[] = [];
  private knots: [number, number][] = [];
  private density: number;
  private lowK: number;
  private slant = Math.tan(THREE.MathUtils.degToRad(T.slantDeg));
  private dir = new THREE.Vector3();

  constructor(private scene: THREE.Scene, level: LevelData) {
    const low = lowTier();
    this.lowK = low ? T.lowOpacityK : 1;
    const segs = (level.segments as unknown as SegLook[]).slice().sort((a, b) => a.x0 - b.x0);
    const c = T.crossfadeM / 2;
    for (const s of segs) {
      const d = s.look?.rainDensity ?? T.defaultDensity;
      this.knots.push([s.x0 + c, d], [s.x1 - c, d]);
    }
    this.density = this.sample(level.spawn.x);

    const all = T.layers;
    const specs = low ? [all[0]!, all[all.length - 1]!].slice(0, Math.max(1, T.lowLayers)) : all;
    const slantRad = THREE.MathUtils.degToRad(T.slantDeg);
    specs.forEach((spec, i) => {
      const tex = rainStreakTexture(low ? T.texLow : T.texHigh, spec, slantRad, 101 + i * 17);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.renderOrder = T.renderOrder;
      mesh.frustumCulled = false;
      mesh.visible = false;
      scene.add(mesh);
      this.layers.push({ spec, mesh, mat, tex, ax: 0, ay: 0 });
    });
  }

  /** Kepadatan di posisi x: interpolasi halus antar segmen. */
  private sample(x: number): number {
    const k = this.knots;
    if (!k.length) return T.defaultDensity;
    if (x <= k[0]![0]) return k[0]![1];
    for (let i = 1; i < k.length; i++) {
      const [x1, d1] = k[i]!;
      if (x <= x1) {
        const [x0, d0] = k[i - 1]!;
        const t = x1 === x0 ? 1 : (x - x0) / (x1 - x0);
        return d0 + (d1 - d0) * t * t * (3 - 2 * t);
      }
    }
    return k[k.length - 1]![1];
  }

  update(dt: number, camera: THREE.PerspectiveCamera, camX: number): void {
    this.density += (this.sample(camX) - this.density) * (1 - Math.exp(-dt / T.smoothSec));
    camera.getWorldDirection(this.dir);
    const dz = Math.max(0.2, -this.dir.z);
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    for (const L of this.layers) {
      const s = L.spec;
      const op = s.opacity * this.density * this.lowK;
      L.mesh.visible = op > 0.004;
      if (!L.mesh.visible) continue;
      L.mat.opacity = op;
      const dist = camera.position.z - s.z;
      const vh = 2 * dist * tanH;
      const h = vh * 1.3, w = vh * camera.aspect * 1.15;
      const t = dist / dz;
      const cx = camera.position.x + this.dir.x * t;
      const cy = camera.position.y + this.dir.y * t;
      L.mesh.position.set(cx, cy, s.z);
      L.mesh.scale.set(w, h, 1);
      L.tex.repeat.set(w / s.tile, h / s.tile);
      const v = (dt * s.fall) / s.tile;
      L.ay = (L.ay + v) % 1;
      L.ax = (L.ax + v * this.slant) % 1; // gulir searah goresan
      L.tex.offset.set((L.ax + (s.follow * (cx - w / 2)) / s.tile) % 1, L.ay);
    }
  }

  dispose(): void {
    for (const L of this.layers) {
      this.scene.remove(L.mesh);
      L.mesh.geometry.dispose();
      L.mat.dispose();
      L.tex.dispose();
    }
    this.layers.length = 0;
  }
}
