// Alat bersama Prompt 3: deteksi tier, RNG berbenih, tekstur kanvas (goresan hujan, genangan).
import * as THREE from "three";
import type { RainLayerSpec } from "../levels/fxTune";
import { shadowTier } from "./ShadowKit";

/** low untuk layar sentuh atau ?shadow=low. ?shadow=off mengikuti jenis pointer. */
export function lowTier(): boolean {
  const t = shadowTier();
  if (t === "low") return true;
  if (t === "high") return false;
  return typeof matchMedia === "function" ? !matchMedia("(pointer: fine)").matches : false;
}

export function canvas2d(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

export function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Tekstur goresan hujan yang bisa diulang mulus (setiap goresan digambar dengan pembungkus 3x3). */
export function rainStreakTexture(size: number, spec: RainLayerSpec, slantRad: number, seed: number): THREE.CanvasTexture {
  const [c, g] = canvas2d(size, size);
  const rnd = seeded(seed);
  const k = size / 512;
  const [r, gg, b] = hexRgb(spec.color);
  const sn = Math.sin(slantRad), cs = Math.cos(slantRad);
  g.lineCap = "round";
  for (let i = 0; i < spec.count; i++) {
    const x = rnd() * size, y = rnd() * size;
    const len = (spec.lenPx[0] + rnd() * (spec.lenPx[1] - spec.lenPx[0])) * k;
    const w = Math.max(0.9, spec.widthPx * k * (0.7 + rnd() * 0.6));
    const a = 0.4 + rnd() * 0.6;
    const dx = -len * sn, dy = len * cs; // turun ke kiri: bentuk "/"
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const x0 = x + ox, y0 = y + oy;
      if (Math.max(x0, x0 + dx) < -w || Math.min(x0, x0 + dx) > size + w || y0 > size + w || y0 + dy < -w) continue;
      const gr = g.createLinearGradient(x0, y0, x0 + dx, y0 + dy);
      gr.addColorStop(0, `rgba(${r},${gg},${b},0)`); // ekor memudar
      gr.addColorStop(0.65, `rgba(${r},${gg},${b},${a * 0.45})`);
      gr.addColorStop(1, `rgba(${r},${gg},${b},${a})`); // kepala tetesan
      g.strokeStyle = gr;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + dx, y0 + dy);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

let puddleTex: THREE.CanvasTexture | null = null;
/** Wadah genangan: bercak gelap bulat bertepi lembut (diskalakan jadi elips). */
export function puddleTexture(): THREE.CanvasTexture {
  if (puddleTex) return puddleTex;
  const [c, g] = canvas2d(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(3,9,15,0.9)");
  gr.addColorStop(0.55, "rgba(3,9,15,0.55)");
  gr.addColorStop(1, "rgba(3,9,15,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  puddleTex = new THREE.CanvasTexture(c);
  puddleTex.colorSpace = THREE.SRGBColorSpace;
  return puddleTex;
}
