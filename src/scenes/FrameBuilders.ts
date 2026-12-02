// Pembuat potongan siluet bingkai depan (L0) per FrameKind: forest, pipes, industrial, bunker.
import * as THREE from "three";
import type { FrameKind } from "../levels/LevelSchema";
import { FRAME_TUNE as F } from "../levels/levelConfig";
import { InstPool, xf } from "./InstPool";

export type FrameTrack = { idx: number; wx: number; z: number; seg: number; pool: InstPool };

export type FramePools = {
  box: InstPool;
  cyl: InstPool;
  bush: InstPool;
  tracks: FrameTrack[];
  all: InstPool[];
};

const HPI = Math.PI / 2;

export function emitFrameChunk(
  kind: FrameKind,
  seg: number,
  x: number,
  zBase: number,
  r: () => number,
  p: FramePools,
): void {
  const z = zBase + r() * F.zSpan;
  const push = (pool: InstPool, mx: THREE.Matrix4, wx = x) => {
    const idx = pool.add(mx, undefined, F.fadeMin);
    if (idx >= 0) p.tracks.push({ idx, wx, z, seg, pool });
  };
  const bar = (ax: number, ay: number, bx: number, by: number, th: number) =>
    push(p.box, xf((ax + bx) / 2, (ay + by) / 2, z, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), th, th), (ax + bx) / 2);

  if (kind === "forest") {
    // batang gelap + dahan atas menggantung + semak rendah
    const lean = (r() - 0.5) * 0.25;
    const w = 0.28 + r() * 0.24;
    push(p.cyl, xf(x, 4.5, z, lean, w, 10, w));
    bar(x + lean * 2, 4.3 + r() * 0.4, x + (r() < 0.5 ? -1 : 1) * (2.2 + r() * 1.4), 3.6 + r() * 0.6, 0.11);
    for (let i = 0; i < 3; i++) {
      const bx = x + (r() - 0.5) * 1.8;
      push(p.bush, xf(bx, -0.35, z + 0.1, (r() - 0.5) * 0.3, 0.9 + r() * 0.6, 0.8 + r() * 0.7, 1), bx);
    }
  } else if (kind === "pipes") {
    // pipa vertikal, pipa horizontal atas & bawah, katup silang
    push(p.cyl, xf(x, 3.2, z, 0, 0.16, 7.6, 0.16));
    push(p.cyl, xf(x + 2.2, 0.25, z + 0.1, HPI, 0.14, 4.6, 0.14), x + 2.2);
    push(p.cyl, xf(x + 1.4, 4.55, z, HPI, 0.12, 3.8, 0.12), x + 1.4);
    push(p.box, xf(x + 0.25, 1.4, z + 0.15, 0.4, 0.38, 0.08, 0.08), x + 0.25);
    push(p.bush, xf(x - 0.6, -0.3, z + 0.15, 0, 0.8, 0.75, 1), x - 0.6);
  } else if (kind === "industrial") {
    // tiang girder + rangka silang + balok atas
    push(p.box, xf(x, 3.8, z, 0, 0.34, 9.5, 0.34));
    bar(x, 0.4, x + 1.4, 2.2, 0.09);
    bar(x + 1.4, 0.4, x, 2.2, 0.09);
    push(p.box, xf(x + 2.2, 4.6, z, 0, 5.0, 0.32, 0.32), x + 2.2);
    push(p.cyl, xf(x + 2.0, 0.22, z + 0.15, HPI, 0.13, 3.4, 0.13), x + 2.0);
  } else {
    // bunker: rusuk beton tebal + ambang atas + kabel menggantung
    push(p.box, xf(x, 3.4, z, 0, 0.58, 8.6, 0.45));
    push(p.box, xf(x + 2.4, 4.45, z, 0, 5.4, 0.75, 0.45), x + 2.4);
    bar(x + 0.4, 4.15, x + 2.8, 3.85, 0.05);
  }
}
