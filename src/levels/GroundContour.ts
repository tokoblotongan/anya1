// Kontur tanah basah: gundukan gelap + batu kecil (InstancedMesh → 2 draw call per lantai).
// Hanya di belakang jalur main (z < -1.2) dan sedikit di depan, supaya tidak mengganggu kaki Anya.
import * as THREE from "three";
import type { LevelPlatform } from "./LevelSchema";
import { toon } from "../scenes/ToonKit";

export function buildGroundContour(pl: LevelPlatform, avoid: [number, number][]): THREE.Object3D {
  const g = new THREE.Group();
  const top = pl.y + pl.h;
  const mat = toon("#0A141E", 0.28); // mate gelap, hanya tepi yang menyala oleh rim biru
  let seed = Math.floor(pl.x * 13) + 101;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const free = (x: number) => !avoid.some(([a, b]) => x > a - 1.2 && x < b + 1.2);

  const mounds: THREE.Matrix4[] = [];
  const rocks: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const put = (list: THREE.Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number) => {
    e.set(0, ry, 0);
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(sx, sy, sz)));
  };

  for (let x = pl.x + 1; x < pl.x + pl.w - 1; x += 2.2 + rnd() * 1.6) {
    if (!free(x)) continue;
    const s = 0.7 + rnd() * 0.8;
    put(mounds, x, top - 0.3, -1.3 - rnd() * 3.2, 1.8 * s, 0.5 * s, 1.3 * s, rnd() * 3);
    if (rnd() < 0.7) put(rocks, x + rnd() * 1.5, top + 0.02, -1.0 - rnd() * 2.5, 1.4, 0.65, 1.1, rnd() * 3);
    if (rnd() < 0.35) put(rocks, x + rnd() * 2, top, 1.2 + rnd() * 1.2, 0.8, 0.4, 0.7, rnd() * 3); // batu rendah di depan
  }

  const make = (geo: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((mx, i) => im.setMatrixAt(i, mx));
    im.count = list.length;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    g.add(im);
  };
  make(new THREE.SphereGeometry(0.9, 10, 6), mounds);
  make(new THREE.DodecahedronGeometry(0.3, 0), rocks);
  return g;
}
