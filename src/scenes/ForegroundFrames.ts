// L0 bingkai depan: potongan siluet terpaku di dunia (alpha memudar di tengah & depan Anya) + semak sudut mengikuti kamera.
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { CAMERA_TUNE, FRAME_TUNE as F, TERRAIN_TUNE } from "../levels/levelConfig";
import { createTerrainSampler } from "../levels/Terrain";
import { bushClusterGeometry, rng } from "./FoliageGeo";
import { emitFrameChunk, type FramePools } from "./FrameBuilders";
import { fadeMaterial, InstPool } from "./InstPool";
import { segFrame, type ViewInfo } from "./SegmentLook";

const D = CAMERA_TUNE.distance;

export class ForegroundFrames {
  private pools: FramePools;
  private corners = new THREE.Group();
  private zCorner: number;

  constructor(scene: THREE.Scene, private level: LevelData, fgHex: string, private zBase: number) {
    const mat = fadeMaterial(fgHex, false);
    const box = new InstPool(new THREE.BoxGeometry(1, 1, 1), mat, 400, true);
    const cyl = new InstPool(new THREE.CylinderGeometry(1, 1, 1, 8), mat, 220, true);
    const bush = new InstPool(bushClusterGeometry(), mat, 220, true);
    this.pools = { box, cyl, bush, tracks: [], all: [box, cyl, bush] };
    const terrain = createTerrainSampler(level);
    const useT = TERRAIN_TUNE.enabled;
    const followK = TERRAIN_TUNE.propFollowK;
    const skirt = useT ? TERRAIN_TUNE.propSkirtDepthM : 0;
    const mTmp = new THREE.Matrix4();

    const r = rng(5);
    level.segments.forEach((s, si) => {
      const frame = segFrame(level, si);
      const [sMin, sMax] = F.spacingM[frame];
      const start = si === 0 ? level.bounds.minX + 3 : s.x0 + 3;
      const end = si === level.segments.length - 1 ? level.bounds.maxX + 4 : s.x1 - 2;
      for (let x = start; x < end; x += sMin + r() * (sMax - sMin)) {
        const before = this.pools.tracks.length;
        emitFrameChunk(frame, si, x, zBase, r, this.pools);
        if (useT && si === 0) {
          const gy = terrain.groundY(x) * followK;
          for (let k = before; k < this.pools.tracks.length; k++) {
            const tr = this.pools.tracks[k]!;
            tr.pool.mesh.getMatrixAt(tr.idx, mTmp);
            // Geser y mengikuti propFollowK dan perpanjang skala/posisi bawah agar pangkal batang & semak tidak menggantung di lembah
            mTmp.elements[13]! += gy - skirt * 0.5;
            mTmp.elements[5]! += skirt;
            tr.pool.mesh.setMatrixAt(tr.idx, mTmp);
          }
        }
      }
    });
    for (const p of this.pools.all) { p.finish(); p.mesh.renderOrder = 8; scene.add(p.mesh); }

    this.zCorner = zBase + 0.5;
    this.buildCorners(fgHex);
    scene.add(this.corners);
  }

  private buildCorners(fgHex: string): void {
    const m = new THREE.MeshBasicMaterial({ color: fgHex, fog: false, side: THREE.DoubleSide });
    const g = bushClusterGeometry();
    for (const side of [-1, 1]) {
      const bush = new THREE.Mesh(g, m);
      bush.scale.set(F.cornerScale[0], F.cornerScale[1], 1);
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
