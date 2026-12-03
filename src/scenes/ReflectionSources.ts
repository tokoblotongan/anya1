// Sumber cahaya statis untuk pantulan genangan, diturunkan dari data level (tanpa geometri tambahan di JSON).
import { REFLECT_TUNE as T } from "../levels/fxTune";
import type { LevelData } from "../levels/LevelSchema";
import { LIGHT_COLORS } from "../levels/lightTune";
import { POLISH_TUNE } from "../levels/polishTune";
import { createTerrainSampler } from "../levels/Terrain";
import { TERRAIN_TUNE } from "../levels/terrainTune";

export type Streak = { x: number; y: number; z0: number; len: number; w: number; color: string; k: number };
export type PuddleSpot = { x: number; y: number; z: number; w: number; d: number };

const lenFrom = (z0: number): number => Math.max(0.6, Math.min(T.streakLen, T.frontZ - z0));

const prng = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

export function collectReflections(d: LevelData): {
  streaks: Streak[];
  puddles: PuddleSpot[];
  droppedPuddles: string[];
} {
  const streaks: Streak[] = [];
  const puddles: PuddleSpot[] = [];
  const droppedPuddles: string[] = [];
  const terrain = createTerrainSampler(d);
  const useT = TERRAIN_TUNE.enabled;

  const tryPuddle = (label: string, x: number, baseY: number, z: number, w: number, depth: number): void => {
    if (!useT) {
      puddles.push({ x, y: baseY, z, w, d: depth });
      return;
    }
    const { deg } = terrain.slopeDegAt(x);
    if (deg >= TERRAIN_TUNE.puddleMaxSlopeDeg) {
      droppedPuddles.push(`${label}@x=${x.toFixed(2)}(slope=${deg.toFixed(1)}°)`);
      return;
    }
    const hw = w * 0.5;
    const minGy = Math.min(terrain.groundY(x - hw), terrain.groundY(x), terrain.groundY(x + hw));
    puddles.push({ x, y: baseY + minGy, z, w, d: depth });
  };

  const add = (label: string, x: number, y: number, z0: number, color: string, k: number, w = T.streakWidth, puddle = true): void => {
    const len = lenFrom(z0);
    const gy = useT ? terrain.groundY(x) : 0;
    streaks.push({ x, y: y + gy, z0, len, w, color, k });
    if (puddle) tryPuddle(label, x, y, z0 + len * 0.38, T.puddleSize[0], T.puddleSize[1]);
  };
  for (const p of d.props) {
    if (p.kind === "truck") {
      // dua lampu belakang merah; genangan satu di belakang truk
      for (const z of [-1.2, 0.7]) add(p.id, p.x - 0.12, p.y, z, LIGHT_COLORS.tailRed, T.tailK, T.streakWidth * 0.85, false);
      tryPuddle(p.id, p.x - 1.0, p.y, 1.0, 2.6, 1.6);
    } else if (p.kind === "warehouse") {
      for (const dx of [5, 13, 20]) if (dx < p.w - 0.5) add(`${p.id}_${dx}`, p.x + dx, p.y, -1.4, LIGHT_COLORS.warehouseNeon, T.neonK);
    } else if (p.kind === "bunker") {
      for (const dx of [3, 8, 13]) if (dx < p.w - 0.5) add(`${p.id}_${dx}`, p.x + dx, p.y, -1.2, LIGHT_COLORS.bunkerNeon, T.neonK);
    } else if (p.kind === "quarantine_cage") {
      add(p.id, p.x + p.w / 2, p.y, 0.4, LIGHT_COLORS.cageLamp, T.lampK, T.streakWidth * 0.7);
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
  // Prompt 5A: Genangan lebar dari puddleZones dengan seed tetap per segmen
  const Z = POLISH_TUNE.puddleZones;
  for (const seg of d.segments) {
    const zones = seg.look?.puddleZones;
    if (!zones) continue;
    for (const zone of zones) {
      const rnd = prng(Z.seedOffset + seg.x0 * 17 + zone.x * 3);
      const sizeW = Z.sizeMin + rnd() * (Z.sizeMax - Z.sizeMin);
      const sizeD = sizeW * (0.6 + rnd() * 0.4);
      tryPuddle(
        `zone_${seg.id}_${zone.x}`,
        zone.x + zone.w / 2,
        Z.yOffset,
        zone.z ?? (0.5 + rnd() * 1.0),
        sizeW,
        zone.d ?? sizeD,
      );
    }
  }
  return { streaks, puddles, droppedPuddles };
}
