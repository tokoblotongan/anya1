// Pengujian mandiri medan, tanjakan, meluncur, & celah pagar (murni, tanpa Three.js).
import type { LevelData } from "./LevelSchema";
import { FENCE_PATROL_TUNE } from "./levelConfig";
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
  const prev = TERRAIN_TUNE.enabled;

  try {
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

    // Uji 1: Bot berjalan berdiri dari x=3 melewati tanjakan (x<=7.2) ke x=16 — tidak sliding di tanjakan & tetap stand saat naik
    TERRAIN_TUNE.enabled = true;
    const gWalk = new Level1Logic(level);
    gWalk.player.x = 3.0;
    gWalk.player.y = t1.groundY(3.0);
    let badUphillSlide = false;
    let badNonStand = false;
    for (let i = 0; i < 12 / DT; i++) {
      const sBefore = t1.slopeDegAt(gWalk.player.x);
      const wasSliding = gWalk.player.sliding;
      gWalk.step(DT, I({ move: 1 }));
      if (!wasSliding && sBefore.downhillDir === -1 && gWalk.player.sliding) badUphillSlide = true;
      if (gWalk.player.x <= 7.2 && gWalk.player.pose !== "stand") badNonStand = true;
      if (gWalk.player.x >= 16.0) break;
    }
    out.push({
      name: "1: jalan naik stand x=3..16",
      pass: gWalk.player.x >= 16.0 && !badUphillSlide && !badNonStand,
      detail: `x=${gWalk.player.x.toFixed(2)}, uphillSlide=${badUphillSlide}, nonStand=${badNonStand}`,
    });

    // Uji 2: Bot masuk lereng turun >15° -> sliding mulai, lalu berhenti setelah histeresis di lembah
    let firstSteepX: number | null = null;
    for (let x = 0; x <= 30; x += 0.01) {
      const s = t1.slopeDegAt(x);
      if (s.downhillDir === 1 && s.deg > TERRAIN_TUNE.slideStartDeg + 1.5) {
        firstSteepX = x;
        break;
      }
    }
    const startX = firstSteepX !== null ? firstSteepX : 8.4;
    const gSlide = new Level1Logic(level);
    gSlide.player.x = startX;
    gSlide.player.y = t1.groundY(startX);
    let slid = false;
    let stopped = false;
    let safeDitch = true;
    for (let i = 0; i < 6 / DT; i++) {
      gSlide.step(DT, I({}));
      if (gSlide.player.sliding) slid = true;
      if (slid && !gSlide.player.sliding) stopped = true;
      if (gSlide.player.x >= 40.8) safeDitch = false;
    }
    out.push({
      name: "2: turun >15° slide & berhenti",
      pass: firstSteepX !== null && slid && stopped && safeDitch,
      detail: `startX=${startX.toFixed(2)}, slid=${slid}, stopped=${stopped}, safeDitch=${safeDitch}`,
    });

    // Uji 3 & 4: Merangkak di bawah pagar pada zona rata x=19.5..27 dengan enabled=true vs enabled=false (bandingkan jejak)
    const runFence = (enabled: boolean) => {
      TERRAIN_TUNE.enabled = enabled;
      const g = new Level1Logic(level);
      g.player.x = 19.5;
      g.player.y = enabled ? t1.groundY(19.5) : 0;
      const trace: number[] = [];
      for (let i = 0; i < 12 / DT; i++) {
        g.step(DT, I({ move: 1, crouch: true }));
        if (i % 60 === 0) trace.push(Number(g.player.x.toFixed(3)));
        if (g.player.x >= 27.0) break;
      }
      return { x: g.player.x, y: g.player.y, lit: g.lit, trace };
    };
    const rOn = runFence(true);
    const rOff = runFence(false);
    const maxTraceDiff = rOn.trace.reduce((acc, v, idx) => Math.max(acc, Math.abs(v - (rOff.trace[idx] ?? v))), 0);
    const pk = FENCE_PATROL_TUNE.pack;
    const packPhasesValid =
      pk.count === 3 &&
      pk.fenceStopZ < FENCE_PATROL_TUNE.backFenceZ &&
      pk.ditchTriggerX > 43.2 &&
      pk.warehouseTriggerX > 100 &&
      pk.annexRoofX >= 115.5;
    out.push({
      name: "3: merangkak pagar & fase serigala",
      pass: rOn.x >= 27.0 && rOff.x >= 27.0 && rOn.lit === 0 && packPhasesValid,
      detail: `xOn=${rOn.x.toFixed(2)}, xOff=${rOff.x.toFixed(2)}, lit=${rOn.lit}, packValid=${packPhasesValid}`,
    });
    out.push({
      name: "4: jejak off vs on di zona pagar",
      pass: rOff.x >= 27.0 && Math.abs(rOff.y) < 1e-6 && maxTraceDiff < 0.05,
      detail: `maxTraceDiff=${maxTraceDiff.toFixed(4)}`,
    });
  } finally {
    TERRAIN_TUNE.enabled = prev;
  }

  return out;
}
