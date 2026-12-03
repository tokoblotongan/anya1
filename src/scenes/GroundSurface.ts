// Berkas baru (Prompt 5A): Tekstur tanah 256x256 ber-noise deterministik dengan palet kontrak.
import * as THREE from "three";
import { POLISH_TUNE } from "../levels/polishTune";

const T = POLISH_TUNE.groundTexture;

const prng = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

export function buildGroundTexture(): THREE.CanvasTexture {
  const w = T.sizePx;
  const h = T.sizePx;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const r = prng(T.seed);

  // Base: warna lumpur gelap
  ctx.fillStyle = T.baseColor;
  ctx.fillRect(0, 0, w, h);

  // Bercak lumpur (gelap) dan area basah (biru tipis) dengan seed tetap
  for (let i = 0; i < 120; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 3 + r() * 25;
    const isWet = r() < 0.4;
    ctx.fillStyle = isWet ? T.mudWet : T.mudDark;
    ctx.globalAlpha = 0.15 + r() * 0.25;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * (0.4 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grain halus untuk alur dangkal
  ctx.globalAlpha = 0.08;
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 24;
    img.data[i] = Math.max(0, Math.min(255, img.data[i]! + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1]! + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2]! + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
