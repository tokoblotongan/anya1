// Kontur tanah basah: gundukan gelap kejenuhan rendah + kilau basah di tepi atas + batu kecil.
import * as THREE from "three";
import type { LevelPlatform } from "./LevelSchema";
import { POLISH_TUNE } from "./polishTune";
import type { TerrainSampler } from "./Terrain";
import { TERRAIN_TUNE } from "./terrainTune";
import { toon } from "../scenes/ToonKit";

const CT = POLISH_TUNE.contour;

export function buildGroundContour(
  pl: LevelPlatform,
  avoid: [number, number][],
  terrain?: TerrainSampler,
): THREE.Object3D {
  const g = new THREE.Group();
  const baseTop = pl.y + pl.h;
  const useT = TERRAIN_TUNE.enabled && !!terrain;
  const topAt = (x: number) => baseTop + (useT ? terrain!.groundY(x) * TERRAIN_TUNE.propFollowK : 0);
  const skirt = useT ? TERRAIN_TUNE.propSkirtDepthM : 0;
  const mat = toon(CT.moundHex, CT.rimK);
  const lipMat = new THREE.MeshBasicMaterial({
    color: CT.topLipHex,
    transparent: true,
    opacity: CT.topLipOpacity,
    depthWrite: false,
    fog: false,
  });
  let seed = Math.floor(pl.x * 13) + 101;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const free = (x: number) => !avoid.some(([a, b]) => x > a - 1.2 && x < b + 1.2);

  const mounds: THREE.Matrix4[] = [];
  const lips: THREE.Matrix4[] = [];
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
    const my = topAt(x) - 0.3;
    const mz = -1.3 - rnd() * 3.2;
    const sx = 1.8 * s;
    const sy = 0.5 * s + skirt;
    const sz = 1.3 * s;
    const ry = rnd() * 3;
    put(mounds, x, my - skirt * 0.5, mz, sx, sy, sz, ry);
    put(lips, x, my + (0.5 * s) * 0.88, mz, sx * 0.65, (0.5 * s) * 0.14, sz * 0.45, ry);
    if (rnd() < 0.7) {
      const rx = x + rnd() * 1.5;
      put(rocks, rx, topAt(rx) + 0.02 - skirt * 0.5, -1.0 - rnd() * 2.5, 1.4, 0.65 + skirt * 2, 1.1, rnd() * 3);
    }
    if (rnd() < 0.35) {
      const rx2 = x + rnd() * 2;
      put(rocks, rx2, topAt(rx2) - skirt * 0.5, 1.2 + rnd() * 1.2, 0.8, 0.4 + skirt * 2, 0.7, rnd() * 3);
    }
  }

  const make = (geo: THREE.BufferGeometry, mtr: THREE.Material, list: THREE.Matrix4[]) => {
    const im = new THREE.InstancedMesh(geo, mtr, Math.max(1, list.length));
    list.forEach((mx, i) => im.setMatrixAt(i, mx));
    im.count = list.length;
    im.instanceMatrix.needsUpdate = true;
    g.add(im);
  };
  make(new THREE.SphereGeometry(0.9, 10, 6), mat, mounds);
  make(new THREE.SphereGeometry(0.9, 10, 4), lipMat, lips);
  make(new THREE.DodecahedronGeometry(0.3, 0), mat, rocks);
  return g;
}
