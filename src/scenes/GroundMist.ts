// Kabut rendah bertepi lembut di pertemuan kabut terang dan tanah. Berada di belakang bidang main (z < 0),
// jadi tidak pernah menutupi Anya atau rintangan. Memudar saat memasuki segmen terakhir (bunker).
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { POLISH_TUNE } from "../levels/polishTune";
import { lowTier } from "./FxKit";

const T = POLISH_TUNE.mist;
const TAU = Math.PI * 2;
const sm = THREE.MathUtils.smoothstep;

type Layer = { mesh: THREE.Mesh; tex: THREE.Texture; mat: THREE.MeshBasicMaterial; base: number; drift: number };

/** Alfa saja (putih): profil vertikal lembut + variasi horizontal yang bisa diulang tanpa sambungan. */
function mistTexture(): THREE.CanvasTexture {
  const w = T.texW, h = T.texH;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1); // 0 dasar, 1 puncak
    const prof = sm(v, 0, 0.16) * (1 - sm(v, 0.3, 1));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = 0.5
        + 0.26 * Math.sin(TAU * (u * 3 + v * 0.7))
        + 0.16 * Math.sin(TAU * (u * 7 + 0.31 + v * 1.9))
        + 0.1 * Math.sin(TAU * (u * 13 + 0.77 - v * 2.3));
      const a = Math.max(0, Math.min(1, prof * (0.5 + 0.5 * n)));
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export class GroundMist {
  private layers: Layer[] = [];
  private geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private group = new THREE.Group();
  private endX: number;
  private disposed = false;

  constructor(private scene: THREE.Scene, data: LevelData) {
    this.endX = data.segments[data.segments.length - 1]?.x0 ?? data.bounds.maxX;
    const low = lowTier();
    const specs = low ? T.layers.slice(0, T.lowLayers) : T.layers;
    const k = low ? T.lowOpacityK : 1;
    const base = mistTexture();
    specs.forEach((s, i) => {
      const tex = i === 0 ? base : base.clone();
      tex.needsUpdate = true;
      tex.repeat.set(T.widthM / T.tileM, 1);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, color: T.color, transparent: true, opacity: s.op * k, depthWrite: false, fog: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.scale.set(T.widthM, s.h, 1);
      mesh.position.set(data.spawn.x, 0, s.z);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.layers.push({ mesh, tex, mat, base: s.op * k, drift: s.drift });
    });
    this.group.name = "groundMist";
    scene.add(this.group);
  }

  /** Ikuti kamera; tekstur digeser sesuai posisi dunia ditambah hanyutan lambat. */
  update(_dt: number, time: number, camX: number): void {
    const fade = 1 - sm(camX, this.endX - T.fadeM * 2, this.endX);
    for (const l of this.layers) {
      l.mesh.position.x = camX;
      l.tex.offset.x = (camX + time * l.drift) / T.tileM;
      l.mat.opacity = l.base * fade;
      l.mesh.visible = fade > 0.01;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.group);
    this.geo.dispose();
    for (const l of this.layers) {
      l.mat.dispose();
      l.tex.dispose();
    }
  }
}
