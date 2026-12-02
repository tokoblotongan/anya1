// Pengganti PointLight dekor: halo sprite additive + cahaya lantai datar. Murah, tanpa rekompilasi shader.
import * as THREE from "three";
import { radialTexture } from "./ToonKit";

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const tex = new Map<string, THREE.CanvasTexture>();
function glowTexture(hex: string): THREE.CanvasTexture {
  let t = tex.get(hex);
  if (!t) tex.set(hex, (t = radialTexture(rgba(hex, 0.9))));
  return t;
}

/** Halo bulat menghadap kamera (lampu, neon, lampu belakang truk, lampu alarm). */
export function halo(hex: string, sx: number, sy: number, opacity = 1): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(hex), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }),
  );
  s.scale.set(sx, sy, 1);
  return s;
}

/** Bercak cahaya datar di lantai (menggantikan genangan cahaya dari PointLight). */
export function floorWash(hex: string, w: number, d: number, opacity = 0.3): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(hex), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }),
  );
  m.renderOrder = 1;
  return m;
}
