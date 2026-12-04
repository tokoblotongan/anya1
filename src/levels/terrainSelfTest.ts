// Pengujian mandiri medan & meluncur (murni, tanpa Three.js).
import type { LevelData } from "./LevelSchema";
import { TERRAIN_TUNE } from "./terrainTune";
import { createTerrainSampler } from "./Terrain";
import { Level1Logic } from "../scenes/Level1Logic";
import type { PlayerInput } from "../scenes/PlayerController";

export type TerrainTestResult = { name: string; pass: boolean; detail: string };

const I = (o: Partial<PlayerInput>): PlayerInput => ({
  move: 0, run: false, crouch: false, jumpPressed: false, actionPressed: false, ...o,
});

export function runTerrainSelfTests(level: LevelData): TerrainTestResult[] {
  const out: TerrainTestResult[] = [];
  const DT = 1 / 120;

  // (a) groundY deterministik dan kontinu
  const t1 = createTerrainSampler(level, true);
  const t2 = createTerrainSampler(level, true);
  let maxJump = 0;
  let det = true;
  for (let x = 0; x <= 30; x += 0.05) {
    const y1 = t1.groundY(x);
    if (y1 !== t2.groundY(x)) det = false;
    maxJump = Math.max(maxJump, Math.abs(t1.groundY(x + 0.05) - y1));
  }
  out.push({ name: "a: deterministik & kontinu", pass: det && maxJump < 0.03, detail: `maxJump=${maxJump.toFixed(4)}` });

  // (b) kemiringan tidak melewati batas
  let maxDeg = 0;
  for (let x = 0; x <= 30; x += 0.1) maxDeg = Math.max(maxDeg, t1.slopeDegAt(x).deg);
  out.push({ name: "b: kemiringan <= maxSlopeDeg", pass: maxDeg <= TERRAIN_TUNE.maxSlopeDeg + 0.5, detail: `maxDeg=${maxDeg.toFixed(1)}°` });

  // (c) zona rata tepat rata
  let flatErr = 0;
  for (const z of t1.flatZones) {
    for (let x = z.x0; x <= z.x1; x += 0.1) flatErr = Math.max(flatErr, Math.abs(t1.groundY(x)));
  }
  out.push({ name: "c: zona rata tepat y=0", pass: flatErr < 1e-6, detail: `err=${flatErr}` });

  // (d) & (e) hitung otomatis titik awal slide (lereng turun ke kanan) & pastikan berhenti sebelum parit
  let firstSteepX: number | null = null;
  for (let x = 0; x <= 30; x += 0.01) {
    const s = t1.slopeDegAt(x);
    if (s.downhillDir === 1 && s.deg > TERRAIN_TUNE.slideStartDeg + 1.5) {
      firstSteepX = x;
      break;
    }
  }
  const startX = firstSteepX !== null ? firstSteepX : 8.4;

  const prev = TERRAIN_TUNE.enabled;
  let slid = false;
  let stopped = false;
  let safeDitch = true;
  try {
    TERRAIN_TUNE.enabled = true;
    const g = new Level1Logic(level);
    g.player.x = startX;
    g.player.y = t1.groundY(startX);
    for (let i = 0; i < 6 / DT; i++) {
      g.step(DT, I({}));
      if (g.player.sliding) slid = true;
      if (slid && !g.player.sliding) stopped = true;
      if (g.player.x >= 40.8) safeDitch = false;
    }
  } finally {
    TERRAIN_TUNE.enabled = prev;
  }
  out.push({
    name: "d: slide & histeresis",
    pass: firstSteepX !== null && slid && stopped,
    detail: `startX=${startX.toFixed(2)}, slid=${slid}, stopped=${stopped}`,
  });
  out.push({ name: "e: momentum tertahan di zona rata", pass: safeDitch, detail: `safeBeforeDitch=${safeDitch}` });

  // (f) enabled=false menjaga simulasi dasar berjalan normal sampai pagar
  const prevF = TERRAIN_TUNE.enabled;
  let gOffX = 0;
  let gOffY = 0;
  try {
    TERRAIN_TUNE.enabled = false;
    const gOff = new Level1Logic(level);
    for (let i = 0; i < 15 / DT; i++) {
      gOff.step(DT, I({ move: 1, crouch: gOff.player.x > 20 && gOff.player.x < 23 }));
    }
    gOffX = gOff.player.x;
    gOffY = gOff.player.y;
  } finally {
    TERRAIN_TUNE.enabled = prevF;
  }
  out.push({ name: "f: saklar mati identik", pass: gOffX > 25 && gOffY === 0, detail: `x=${gOffX.toFixed(2)}, y=${gOffY}` });

  return out;
}
