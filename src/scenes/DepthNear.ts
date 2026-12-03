// L1 depan-main (ilalang pendek z 0,5..1,9 yang memudar di depan Anya) dan L3 belakang-main (pagar & semak z −1..−5).
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { DEPTH_TUNE as T, TERRAIN_TUNE } from "../levels/levelConfig";
import { createTerrainSampler } from "../levels/Terrain";
import { bushClusterGeometry, grassClumpGeometry, makeBackFence, rng } from "./FoliageGeo";
import { fadeMaterial, InstPool, xf } from "./InstPool";
import { segFrame } from "./SegmentLook";

export class DepthNear {
  private grassPool: InstPool;
  private grassPos: { idx: number; x: number }[] = [];

  constructor(scene: THREE.Scene, level: LevelData, fog: THREE.Color) {
    const pal = level.look.palette;
    const cL1 = "#" + new THREE.Color(pal.fgSilhouetteHex).lerp(fog, T.fogMixL1).getHexString();
    const cL3 = "#" + new THREE.Color(pal.playGroundHex).lerp(fog, T.fogMixL3).getHexString();
    const terrain = createTerrainSampler(level);
    const useT = TERRAIN_TUNE.enabled;

    const holes: [number, number][] = level.hazards.map((h) => [h.x - 0.4, h.x + h.w + 0.4]);
    const blocked: [number, number][] = holes.concat(
      level.props
        .filter((p) => ["warehouse", "bunker", "quarantine_cage"].includes(p.kind))
        .map((p) => [p.x, p.x + p.w] as [number, number]),
    );
    const open = (x: number) => !blocked.some(([a, b]) => x > a && x < b);

    // L1: ilalang pendek (0.18–0.45 m) di sepanjang tepi depan jalur main
    const r = rng(31);
    this.grassPool = new InstPool(grassClumpGeometry(), fadeMaterial(cL1, true), 900, true);
    for (const pl of level.platforms) {
      if (pl.kind !== "ground") continue;
      const baseTop = pl.y + pl.h;
      for (let x = pl.x + 1; x < pl.x + pl.w - 1; x += T.grassSpacing * (0.7 + r() * 0.6)) {
        if (!open(x)) continue;
        const top = baseTop + (useT ? terrain.groundY(x) : 0);
        const h = T.grassMinH + r() * (T.grassMaxH - T.grassMinH);
        const z = 0.5 + r() * 1.4;
        const idx = this.grassPool.add(xf(x, top, z, (r() - 0.5) * 0.18, 0.8 + r() * 0.5, h, 1), undefined, 1);
        if (idx >= 0) this.grassPos.push({ idx, x });
      }
    }
    this.grassPool.finish();
    scene.add(this.grassPool.mesh);

    // L3: semak & rumpun di belakang jalur main + pagar kawat belakang di segmen awal
    const shrubPool = new InstPool(bushClusterGeometry(), new THREE.MeshBasicMaterial({ color: cL3 }), 400);
    for (const pl of level.platforms) {
      if (pl.kind !== "ground") continue;
      const baseTop = pl.y + pl.h;
      for (let x = pl.x + 2; x < pl.x + pl.w - 2; x += 1.9 + r() * 2.4) {
        if (!open(x)) continue;
        const top = baseTop + (useT ? terrain.groundY(x) : 0);
        shrubPool.add(xf(x, top - 0.05, -1.2 - r() * 3.6, (r() - 0.5) * 0.25, 0.65 + r() * 0.7, 0.45 + r() * 0.55, 1));
      }
    }
    shrubPool.finish();
    scene.add(shrubPool.mesh);

    const fenceSeg = level.segments.find((_, i) => segFrame(level, i) === "pipes");
    if (fenceSeg) {
      scene.add(makeBackFence(fenceSeg.x0 - 4, fenceSeg.x1 + 12, -5.2, 2.5, new THREE.Color(cL3)));
    }
  }

  update(playerX: number): void {
    const ss = THREE.MathUtils.smoothstep;
    for (const g of this.grassPos) {
      const a = T.grassNearAlpha + (1 - T.grassNearAlpha) * ss(Math.abs(g.x - playerX), T.grassClearM, T.grassFullM);
      this.grassPool.setAlpha(g.idx, a);
    }
    this.grassPool.uploadAlpha();
  }
}
