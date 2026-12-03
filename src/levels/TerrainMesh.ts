// Pembangun mesh tanah beralur untuk segmen bermedan (s1) saat TERRAIN_TUNE.enabled = true.
import * as THREE from "three";
import { RENDER_TUNE } from "./levelConfig";
import { POLISH_TUNE } from "./polishTune";
import type { TerrainSampler } from "./Terrain";
import { TERRAIN_TUNE } from "./terrainTune";

const FRONT_Z = 5;
const BACK_Z = FRONT_Z - RENDER_TUNE.groundDepthM;

/**
 * Membangun satu BufferGeometry strip tanah dari x0..x1 yang bagian atasnya mengikuti groundY(x)
 * dan dasar bawahnya rata di y = -depth (sambung rapat dengan platform g1/g2 di kedua ujung).
 */
export function buildTerrainStrip(
  x0: number,
  x1: number,
  depth: number,
  terrain: TerrainSampler,
  mat: THREE.Material,
): { mesh: THREE.Mesh; vertexCount: number } {
  const span = Math.max(0.25, x1 - x0);
  const cols = Math.max(2, Math.ceil(span / Math.max(0.05, TERRAIN_TUNE.meshStepM)));
  const tileM = POLISH_TUNE.groundTexture.tileSizeM;
  const vDepth = RENDER_TUNE.groundDepthM / tileM;
  const vSide = depth / tileM;

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const pushVert = (x: number, y: number, z: number, u: number, v: number): number => {
    const id = pos.length / 3;
    pos.push(x, y, z);
    uv.push(u, v);
    return id;
  };

  // Jarak busur kumulatif sepanjang lereng agar UV tidak meregang di kemiringan
  const xs: number[] = [];
  const ys: number[] = [];
  const arcU: number[] = [];
  let acc = 0;
  for (let i = 0; i <= cols; i++) {
    const x = x0 + (span * i) / cols;
    const y = terrain.groundY(x);
    if (i > 0) acc += Math.hypot(x - xs[i - 1]!, y - ys[i - 1]!);
    xs.push(x);
    ys.push(y);
    arcU.push(acc / tileM);
  }

  // 1. Permukaan atas (grid (cols+1) x 2 sepanjang Z)
  const topBase = 0;
  for (let i = 0; i <= cols; i++) {
    pushVert(xs[i]!, ys[i]!, FRONT_Z, arcU[i]!, 0);
    pushVert(xs[i]!, ys[i]!, BACK_Z, arcU[i]!, vDepth);
  }
  for (let i = 0; i < cols; i++) {
    const a = topBase + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    idx.push(a, c, b, b, c, d);
  }

  // 2. Dinding depan (z = FRONT_Z) agar irisan tanah terlihat pejal di tepi kamera
  const frontBase = pos.length / 3;
  for (let i = 0; i <= cols; i++) {
    pushVert(xs[i]!, ys[i]!, FRONT_Z, arcU[i]!, vSide);
    pushVert(xs[i]!, -depth, FRONT_Z, arcU[i]!, 0);
  }
  for (let i = 0; i < cols; i++) {
    const a = frontBase + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    idx.push(a, b, c, b, d, c);
  }

  // 3. Tutup ujung kiri (x0) & kanan (x1) agar tidak ada celah bila sambungan melengkung
  const addCap = (x: number, yTop: number, flip: boolean) => {
    const o = pos.length / 3;
    pushVert(x, yTop, FRONT_Z, 0, vSide);
    pushVert(x, yTop, BACK_Z, vDepth, vSide);
    pushVert(x, -depth, FRONT_Z, 0, 0);
    pushVert(x, -depth, BACK_Z, vDepth, 0);
    if (flip) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    else idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  };
  addCap(x0, ys[0]!, true);
  addCap(x1, ys[cols]!, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "terrainStrip_s1";
  return { mesh, vertexCount: pos.length / 3 };
}
