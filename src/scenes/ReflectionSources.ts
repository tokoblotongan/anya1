// Sumber cahaya statis untuk pantulan genangan, diturunkan dari data level (tanpa geometri tambahan di JSON).
import { REFLECT_TUNE as T } from "../levels/fxTune";
import type { LevelData } from "../levels/LevelSchema";
import { LIGHT_COLORS } from "../levels/lightTune";

export type Streak = { x: number; y: number; z0: number; len: number; w: number; color: string; k: number };
export type PuddleSpot = { x: number; y: number; z: number; w: number; d: number };

const lenFrom = (z0: number): number => Math.max(0.6, Math.min(T.streakLen, T.frontZ - z0));

export function collectReflections(d: LevelData): { streaks: Streak[]; puddles: PuddleSpot[] } {
  const streaks: Streak[] = [];
  const puddles: PuddleSpot[] = [];
  const add = (x: number, y: number, z0: number, color: string, k: number, w = T.streakWidth, puddle = true): void => {
    const len = lenFrom(z0);
    streaks.push({ x, y, z0, len, w, color, k });
    if (puddle) puddles.push({ x, y, z: z0 + len * 0.38, w: T.puddleSize[0], d: T.puddleSize[1] });
  };
  for (const p of d.props) {
    if (p.kind === "truck") {
      // dua lampu belakang merah; genangan satu di belakang truk
      for (const z of [-1.2, 0.7]) add(p.x - 0.12, p.y, z, LIGHT_COLORS.tailRed, T.tailK, T.streakWidth * 0.85, false);
      puddles.push({ x: p.x - 1.0, y: p.y, z: 1.0, w: 2.6, d: 1.6 });
    } else if (p.kind === "warehouse") {
      for (const dx of [5, 13, 20]) if (dx < p.w - 0.5) add(p.x + dx, p.y, -1.4, LIGHT_COLORS.warehouseNeon, T.neonK);
    } else if (p.kind === "bunker") {
      for (const dx of [3, 8, 13]) if (dx < p.w - 0.5) add(p.x + dx, p.y, -1.2, LIGHT_COLORS.bunkerNeon, T.neonK);
    } else if (p.kind === "quarantine_cage") {
      add(p.x + p.w / 2, p.y, 0.4, LIGHT_COLORS.cageLamp, T.lampK, T.streakWidth * 0.7);
    }
  }
  for (const h of d.hazards) {
    if (h.kind === "water") {
      const seg = d.segments.find((s) => h.x >= s.x0 && h.x <= s.x1);
      const dens = seg?.look?.puddleDensity ?? 0;
      if (dens > 0) {
        puddles.push({
          x: h.x + h.w / 2,
          y: -h.depth + 0.05,
          z: 1.5,
          w: T.puddleSize[0] * 0.8,
          d: T.puddleSize[1] * 0.8,
        });
      }
    }
  }
  return { streaks, puddles };
}
