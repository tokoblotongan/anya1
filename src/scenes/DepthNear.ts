// L1 depan-main (ilalang pendek z 0,5..1,9 yang memudar di depan Anya, plus semak depan jarang di s1)
// dan L3 belakang-main (pagar & semak z −1..−5).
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
    const followK = TERRAIN_TUNE.propFollowK;
    const skirt = useT ? TERRAIN_TUNE.propSkirtDepthM : 0;

    const holes: [number, number][] = level.hazards.map((h) => [h.x - 0.4, h.x + h.w + 0.4]);
    const blocked: [number, number][] = holes.concat(
      level.props
        .filter((p) => ["warehouse", "bunker", "quarantine_cage"].includes(p.kind))
        .map((p) => [p.x, p.x + p.w] as [number, number]),
    );
    const open = (x: number) => !blocked.some(([a, b]) => x > a && x < b);
    const topAt = (x: number, baseTop: number) => baseTop + (useT ? terrain.groundY(x) * followK : 0);

    // L1: ilalang pendek (0.18–0.45 m) di sepanjang tepi depan jalur main
    const r = rng(31);
    this.grassPool = new InstPool(grassClumpGeometry(), fadeMaterial(cL1, true), 900, true);
    for (const pl of level.platforms) {
      if (pl.kind !== "ground") continue;
      const baseTop = pl.y + pl.h;
      for (let x = pl.x + 1; x < pl.x + pl.w - 1; x += T.grassSpacing * (0.7 + r() * 0.6)) {
        if (!open(x)) continue;
        const top = topAt(x, baseTop);
        const h = T.grassMinH + r() * (T.grassMaxH - T.grassMinH);
        const z = 0.5 + r() * 1.4;
        const idx = this.grassPool.add(xf(x, top - skirt * 0.5, z, (r() - 0.5) * 0.18, 0.8 + r() * 0.5, h + skirt, 1), undefined, 1);
        if (idx >= 0) this.grassPos.push({ idx, x });
      }
    }
    this.grassPool.finish();
    this.grassPool.mesh.renderOrder = 7;
    scene.add(this.grassPool.mesh);

    // L1 depan Anya (z = 0.8..1.8): semak rendah jarang di s1 agar sesekali menutupi Anya (maks 1 semak, < 1 dtk jalan)
    const s1 = level.segments.find((s) => s.id === (level.terrain?.segmentId ?? "s1")) ?? level.segments[0];
    const frontDensity = Math.max(0, Math.min(1, TERRAIN_TUNE.bushFrontDensity));
    if (s1 && frontDensity > 0) {
      const fence = level.props.find((p) => p.kind === "fence_gap");
      const fenceX = fence?.x ?? 22;
      const frontBushPool = new InstPool(bushClusterGeometry(), new THREE.MeshBasicMaterial({ color: cL1 }), 32);
      const step = Math.max(3.6, 0.65 / frontDensity);
      let lastPlacedX = -99;
      for (let x = s1.x0 + 4.2; x <= s1.x1 - 3.5; x += step * (0.85 + r() * 0.35)) {
        if (!open(x)) continue;
        if (terrain.isFlat(x) || Math.abs(x - fenceX) < 3.5) continue;
        if (x - lastPlacedX < 3.4) continue; // jaga jarak > 3,4 m agar maks 1 semak menutup Anya pada satu waktu
        const top = topAt(x, 0);
        const sx = 0.62 + r() * 0.25;
        const sy = 0.52 + r() * 0.24;
        const z = 0.85 + r() * 0.85;
        frontBushPool.add(xf(x, top - 0.04 - skirt * 0.4, z, (r() - 0.5) * 0.2, sx, sy + skirt * 0.75, 0.8));
        lastPlacedX = x;
      }
      frontBushPool.finish();
      scene.add(frontBushPool.mesh);
    }

    // L3: semak & rumpun di belakang jalur main + pagar kawat belakang di segmen awal
    const shrubPool = new InstPool(bushClusterGeometry(), new THREE.MeshBasicMaterial({ color: cL3 }), 400);
    for (const pl of level.platforms) {
      if (pl.kind !== "ground") continue;
      const baseTop = pl.y + pl.h;
      for (let x = pl.x + 2; x < pl.x + pl.w - 2; x += 1.9 + r() * 2.4) {
        if (!open(x)) continue;
        const top = topAt(x, baseTop);
        const sy = 0.45 + r() * 0.55;
        shrubPool.add(xf(x, top - 0.05 - skirt * 0.4, -1.2 - r() * 3.6, (r() - 0.5) * 0.25, 0.65 + r() * 0.7, sy + skirt * 0.75, 1));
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
