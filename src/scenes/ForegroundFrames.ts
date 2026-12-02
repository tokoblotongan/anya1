// L0 bingkai depan: potongan siluet terpaku di dunia (alpha memudar di tengah & depan Anya) + semak sudut mengikuti kamera.
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { CAMERA_TUNE, FRAME_TUNE as F } from "../levels/levelConfig";
import { bushClusterGeometry, rng } from "./FoliageGeo";
import { emitFrameChunk, type FramePools } from "./FrameBuilders";
import { fadeMaterial, InstPool, xf } from "./InstPool";
import { segFrame, type ViewInfo } from "./SegmentLook";

const D = CAMERA_TUNE.distance;

export class ForegroundFrames {
  private pools: FramePools;
  private corners = new THREE.Group();
  private zCorner: number;

  constructor(scene: THREE.Scene, private level: LevelData, fgHex: string, private zBase: number) {
    const mat = fadeMaterial(fgHex, false);
    const box = new InstPool(new THREE.BoxGeometry(1, 1, 1), mat, 600, true);
    const cyl = new InstPool(new THREE.CylinderGeometry(1, 1, 1, 8), mat, 320, true);
    const bush = new InstPool(bushClusterGeometry(), mat, 320, true);
    this.pools = { box, cyl, bush, tracks: [], all: [box, cyl, bush] };

    const r = rng(5);
    level.segments.forEach((s, si) => {
      const frame = segFrame(level, si);
      const [sMin, sMax] = F.spacingM[frame];
      const start = si === 0 ? level.bounds.minX + 2 : s.x0 + 2;
      const end = si === level.segments.length - 1 ? level.bounds.maxX + 4 : s.x1 - 1;
      for (let x = start; x < end; x += sMin + r() * (sMax - sMin)) {
        emitFrameChunk(frame, si, x, zBase, r, this.pools);
      }
    });
    for (const p of this.pools.all) { p.finish(); scene.add(p.mesh); }

    this.zCorner = zBase + 0.5;
    this.buildCorners(fgHex);
    scene.add(this.corners);
  }

  private buildCorners(fgHex: string): void {
    const m = new THREE.MeshBasicMaterial({ color: fgHex, fog: false, side: THREE.DoubleSide });
    const g = bushClusterGeometry();
    for (const side of [-1, 1]) {
      const bush = new THREE.Mesh(g, m);
      bush.scale.set(1.5, 1.35, 1);
      bush.rotation.z = -0.18 * side;
      bush.userData.side = side;
      this.corners.add(bush);
    }
    this.corners.frustumCulled = false;
  }

  update(v: ViewInfo, w: number[]): void {
    const ss = THREE.MathUtils.smoothstep;
    const uAnya = (v.playerX - v.camX) / (D * v.tanHalfW);
    for (const t of this.pools.tracks) {
      const sw = w[t.seg] ?? 0;
      if (sw < 0.01) {
        t.pool.setAlpha(t.idx, 0);
        continue;
      }
      const halfW = (D - t.z) * v.tanHalfW;
      const u = (t.wx - v.camX) / Math.max(1, halfW);
      const edgeA = F.fadeMin + (1 - F.fadeMin) * ss(Math.abs(u), F.edgeFrom, F.edgeTo);
      const anyaA = F.fadeMin + (1 - F.fadeMin) * ss(Math.abs(u - uAnya), F.anyaClearU, F.anyaFullU);
      t.pool.setAlpha(t.idx, Math.min(edgeA, anyaA) * sw);
    }
    for (const p of this.pools.all) p.uploadAlpha();

    const dist = D - this.zCorner;
    const halfW = dist * v.tanHalfW;
    const botY = v.camY + dist * v.bottomSlope - 0.15;
    this.corners.position.set(v.camX, botY, this.zCorner);
    for (const c of this.corners.children) {
      c.position.x = (c.userData.side as number) * F.cornerU * halfW;
    }
  }
}
