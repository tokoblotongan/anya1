// Geometri prosedural ringan untuk dedaunan, semak, ilalang, dan pagar belakang L3.
import * as THREE from "three";
import { chainLinkTexture } from "./ToonKit";

/** PRNG deterministik Park-Miller. */
export function rng(seed: number): () => number {
  let s = (Math.floor(seed) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Rumpun ilalang 3 helai melengkung, pivot di dasar (y=0). */
export function grassClumpGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const blades = [
    { x: 0, tilt: 0.08, w: 0.04, h: 1.0 },
    { x: -0.05, tilt: -0.22, w: 0.035, h: 0.82 },
    { x: 0.05, tilt: 0.26, w: 0.035, h: 0.76 },
  ];
  for (const b of blades) {
    const mx = b.x + b.tilt * 0.45, tx = b.x + b.tilt;
    const hw = b.w * 0.5, mw = b.w * 0.3;
    // segmen bawah (quad -> 2 segitiga)
    pos.push(
      b.x - hw, 0, 0, b.x + hw, 0, 0, mx + mw, b.h * 0.55, 0,
      b.x - hw, 0, 0, mx + mw, b.h * 0.55, 0, mx - mw, b.h * 0.55, 0,
    );
    // ujung runcing
    pos.push(mx - mw, b.h * 0.55, 0, mx + mw, b.h * 0.55, 0, tx, b.h, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Siluet semak/dedaunan 5 daun menyebar dari pangkal bawah. */
export function bushClusterGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const fronds = 5;
  for (let i = 0; i < fronds; i++) {
    const a = -0.85 + (i / (fronds - 1)) * 1.7;
    const len = 0.75 + (i % 2) * 0.25;
    const w = 0.24;
    const nx = Math.sin(a) * len, ny = Math.cos(a) * len;
    const px = Math.cos(a) * w, py = -Math.sin(a) * w;
    pos.push(
      0, 0, 0, nx * 0.55 + px, ny * 0.55 + py, 0, nx, ny, 0,
      0, 0, 0, nx, ny, 0, nx * 0.55 - px, ny * 0.55 - py, 0,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Pagar kawat belakang di L3 memakai Texture.clone() dari chainLinkTexture(). */
export function makeBackFence(x0: number, x1: number, z: number, h: number, tint: THREE.Color): THREE.Mesh {
  const tex = chainLinkTexture().clone();
  tex.needsUpdate = true;
  const w = Math.max(1, x1 - x0);
  tex.repeat.set(w / 0.24, h / 0.24);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, color: tint, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  m.position.set(x0 + w / 2, h / 2, z);
  return m;
}
