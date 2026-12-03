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
    // batang ramping + dahan tipis + semak rendah minimal agar bidang main tetap terbuka
    const lean = (r() - 0.5) * 0.18;
    const [wMin, wMax] = F.trunkWidthRange;
    const w = wMin + r() * (wMax - wMin);
    push(p.cyl, xf(x, 4.5, z, lean, w, 10, w));
    if (r() < 0.65) {
      bar(x + lean * 2, 4.4 + r() * 0.3, x + (r() < 0.5 ? -1 : 1) * (1.4 + r() * 0.9), 3.9 + r() * 0.5, 0.07);
    }
    for (let i = 0; i < F.forestBushes; i++) {
      const bx = x + (r() - 0.5) * 1.2;
      push(p.bush, xf(bx, -0.45, z + 0.1, (r() - 0.5) * 0.2, 0.65 + r() * 0.35, 0.55 + r() * 0.35, 1), bx);
    }
  } else if (kind === "pipes") {
    push(p.cyl, xf(x, 3.2, z, 0, 0.12, 7.6, 0.12));
    push(p.cyl, xf(x + 2.0, 0.25, z + 0.1, HPI, 0.11, 4.0, 0.11), x + 2.0);
    push(p.cyl, xf(x + 1.4, 4.55, z, HPI, 0.1, 3.4, 0.1), x + 1.4);
    push(p.box, xf(x + 0.25, 1.4, z + 0.15, 0.4, 0.3, 0.07, 0.07), x + 0.25);
    push(p.bush, xf(x - 0.6, -0.35, z + 0.15, 0, 0.65, 0.55, 1), x - 0.6);
  } else if (kind === "industrial") {
    push(p.box, xf(x, 3.8, z, 0, 0.22, 9.5, 0.22));
    bar(x, 0.4, x + 1.2, 2.1, 0.07);
    bar(x + 1.2, 0.4, x, 2.1, 0.07);
    push(p.box, xf(x + 2.0, 4.6, z, 0, 4.6, 0.22, 0.22), x + 2.0);
    push(p.cyl, xf(x + 1.8, 0.22, z + 0.15, HPI, 0.1, 3.0, 0.1), x + 1.8);
  } else {
    push(p.box, xf(x, 3.4, z, 0, 0.36, 8.6, 0.32));
    push(p.box, xf(x + 2.2, 4.45, z, 0, 5.0, 0.48, 0.32), x + 2.2);
    bar(x + 0.4, 4.15, x + 2.6, 3.85, 0.05);
  }
}
