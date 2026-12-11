// Uji headless Level 2 (12B + 12C + 12D + 12E): uji (a)–(p) Boku, peluk, denyut, pemindai, dekor deterministik, dan jalan penuh.
// Jalankan: npx tsx tools/simulateLv2.ts
import level from "../src/levels/lv2_gema_bawah_tanah.json";
import { DECOR_BUDGET, DECOR_LAYOUT_TUNE, THEME_DENSITIES, type DecorTheme } from "../src/levels/decorTune";
import { assertLevelData, type LevelData } from "../src/levels/LevelSchema";
import { BOKU_TUNE, SCANNER_TUNE } from "../src/levels/level2Tune";
import { buildDecorExclusions, layoutDecor, type DecorPlacement } from "../src/scenes/DecorLayout";
import type { CompanionSignals } from "../src/scenes/Level2Input";
import { Level2Logic } from "../src/scenes/Level2Logic";
import { overlap, type PlayerInput } from "../src/scenes/PlayerController";

const L = assertLevelData(level as LevelData);
const DT = 1 / 120;
const I = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  move: 0, run: false, crouch: false, jumpPressed: false, actionPressed: false, ...o,
});
const S = (o: Partial<CompanionSignals> = {}): CompanionSignals => ({
  whistlePressed: false, holdPressed: false, hugPressed: false, ...o,
});

function assertCheck(name: string, pass: boolean, detail: string) {
  console.log(`${pass ? "✔" : "✘"} ${name}: ${detail}`);
  if (!pass) process.exitCode = 1;
}

// (a) Anya merangkak ke celah ventilasi DITOLAK (x tidak melewati 15)
{
  const g = new Level2Logic(L);
  g.boku.hold();
  g.player.x = 13.0;
  for (let i = 0; i < 6 / DT; i++) g.step(DT, I({ move: 1, crouch: true }));
  assertCheck("(a) Anya merangkak ditolak celah", g.player.x < 15 && g.player.x > 14.5, `x=${g.player.x.toFixed(3)}`);
}

// (b)–(d) Boku menyeberang otomatis, tekan pelat, pintu terbuka, Anya lewat ke x=25, lalu Siul -> Boku kembali & pintu menutup
{
  const g = new Level2Logic(L);
  g.player.x = 13.8;
  g.boku.state.x = 12.8;
  for (let i = 0; i < 6 / DT; i++) {
    g.step(DT, g.player.x < 14.5 ? I({ move: 1 }) : I({ move: 0 }));
    if (g.puzzles.plates[0]!.pressed && g.puzzles.doors[0]!.open >= 0.99) break;
  }
  const bPass = g.boku.state.mode === "hold" && g.puzzles.plates[0]!.pressed && g.boku.state.x > 18;
  assertCheck("(b) Boku otomatis menyeberang & tekan pelat", bPass, `mode=${g.boku.state.mode} x=${g.boku.state.x.toFixed(2)} pressed=${g.puzzles.plates[0]!.pressed}`);

  let minY = g.player.y;
  for (let i = 0; i < 10 / DT; i++) {
    g.step(DT, I({ move: 1, run: true }));
    minY = Math.min(minY, g.player.y);
    if (g.player.x >= 25) break;
  }
  const cPass = g.player.x >= 25 && minY >= -0.01 && g.puzzles.doors[0]!.open >= 0.9;
  assertCheck("(c) pintu terbuka & Anya lewat ke x=25", cPass, `x=${g.player.x.toFixed(2)} doorOpen=${g.puzzles.doors[0]!.open.toFixed(2)} minY=${minY.toFixed(3)}`);

  g.step(DT, I(), S({ whistlePressed: true }));
  for (let i = 0; i < 6 / DT; i++) g.step(DT, I());
  const dPass = g.boku.state.mode === "follow" && g.boku.state.x > 21 && !g.puzzles.plates[0]!.pressed && g.puzzles.doors[0]!.open <= 0.01;
  assertCheck("(d) Siul kembalikan Boku & pintu menutup", dPass, `bokuX=${g.boku.state.x.toFixed(2)} doorOpen=${g.puzzles.doors[0]!.open.toFixed(2)}`);
}

// (e) Tidak ada softlock: Boku di sisi B, Anya di sisi A dengan pintu tertutup, Boku tetap bisa kembali lewat celah
{
  const g = new Level2Logic(L);
  g.player.x = 13.2;
  g.player.facing = 1;
  g.boku.state.x = 19.0;
  g.boku.hold();
  g.puzzles.doors[0]!.open = 0;
  g.step(DT, I(), S({ whistlePressed: true }));
  for (let i = 0; i < 6 / DT; i++) g.step(DT, I());
  assertCheck("(e) anti-softlock Boku kembali lewat celah", g.boku.state.x < 15 && g.puzzles.doors[0]!.open === 0, `bokuX=${g.boku.state.x.toFixed(2)} doorOpen=${g.puzzles.doors[0]!.open.toFixed(2)}`);
}

// (f) Setelah respawn / warpTo tiap checkpoint, Anya di tanah pada x checkpoint, tidak mati, dan Boku <= 2 m
{
  const g = new Level2Logic(L);
  for (let idx = 0; idx < L.checkpoints.length; idx++) {
    const cp = L.checkpoints[idx]!;
    g.player.x = cp.x + 7;
    g.player.y = cp.y + 1.5;
    g.boku.state.x = cp.x - 10;
    g.boku.hold();
    g.warpTo(idx);
    const dist = Math.abs(g.boku.state.x - g.player.x);
    const alive = g.player.y >= L.bounds.killY && g.player.vy === 0 && g.player.grounded;
    const ok = alive && g.player.x === cp.x && g.player.y === cp.y && dist <= 2;
    assertCheck(`(f) warpTo CP ${idx}`, ok, `anya=(${g.player.x},${g.player.y}) grounded=${g.player.grounded} bokuX=${g.boku.state.x} dist=${dist.toFixed(2)}`);
  }
}

// (g) Boku tidak menembus dinding selama 60 detik simulasi acak
{
  const g = new Level2Logic(L);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let penetrated = false;
  let minY = g.boku.state.y;
  const solids = g.solidsForBoku().filter((s) => !s.isGround);
  for (let i = 0; i < 60 / DT; i++) {
    const stepIdx = i % 90 === 0;
    const inp = I({ move: stepIdx ? (rnd() < 0.5 ? 1 : -1) : (i % 180 < 90 ? 1 : -1), run: rnd() > 0.4, crouch: rnd() > 0.7 });
    const sig = S({ whistlePressed: i % 360 === 120, holdPressed: i % 360 === 240 });
    g.step(DT, inp, sig);
    minY = Math.min(minY, g.boku.state.y);
    const bb = g.boku.box();
    if (g.boku.state.x < L.bounds.minX + BOKU_TUNE.lengthM / 2 - 1e-3 || g.boku.state.x > L.bounds.maxX - BOKU_TUNE.lengthM / 2 + 1e-3) penetrated = true;
    for (const s of solids) if (overlap({ ...bb, x0: bb.x0 + 2e-3, x1: bb.x1 - 2e-3, y0: bb.y0 + 2e-3, y1: bb.y1 - 2e-3 }, s)) penetrated = true;
  }
  assertCheck("(g) 60s simulasi acak tanpa tembus dinding", !penetrated && minY >= -0.001, `penetrated=${penetrated} minY=${minY.toFixed(4)}`);
}

// (h) Anya dan Boku (follow) di zona s1 saat denyut terang & pita dekat Boku -> ketahuan -> respawn CP terakhir
{
  const g = new Level2Logic(L);
  g.warpTo(2); // CP 2 di x=26
  let caught = false;
  let respawned = false;
  for (let i = 0; i < 12 / DT; i++) {
    g.step(DT, I({ move: 1 }));
    if (g.events.includes("caught")) caught = true;
    if (g.events.includes("respawn")) { respawned = true; break; }
    g.events.length = 0;
  }
  const dist = Math.abs(g.boku.state.x - g.player.x);
  const ok = caught && respawned && g.player.x === L.checkpoints[2]!.x && dist <= 2;
  assertCheck("(h) ketahuan pemindai s1 & respawn CP", ok, `caught=${caught} respawned=${respawned} x=${g.player.x} bokuDist=${dist.toFixed(2)}`);
}

// (i) Dengan peluk aktif Anya melewati s1 dan s2 tanpa ketahuan
{
  const g = new Level2Logic(L);
  g.warpTo(2);
  g.step(DT, I(), S({ hugPressed: true }));
  let caught = false;
  for (let i = 0; i < 20 / DT; i++) {
    g.step(DT, I({ move: 1, run: true }));
    if (g.events.includes("caught")) caught = true;
    g.events.length = 0;
    if (g.player.x >= 55) break;
  }
  assertCheck("(i) peluk aktif lewati s1 & s2 tanpa ketahuan", !caught && g.player.x >= 55 && g.boku.isHugging, `x=${g.player.x.toFixed(2)} caught=${caught} hug=${g.boku.isHugging}`);
}

// (j) Boku Tahan di x<27, Anya berjalan sendirian melewati s1 dan s2 tanpa ketahuan
{
  const g = new Level2Logic(L);
  g.warpTo(2);
  g.boku.state.x = 26.2;
  g.step(DT, I(), S({ holdPressed: true }));
  let caught = false;
  for (let i = 0; i < 20 / DT; i++) {
    g.step(DT, I({ move: 1, run: true }));
    if (g.events.includes("caught")) caught = true;
    g.events.length = 0;
    if (g.player.x >= 55) break;
  }
  assertCheck("(j) Boku Tahan di x<27, Anya lewati s1 & s2", !caught && g.player.x >= 55 && g.boku.state.x < 27, `anyaX=${g.player.x.toFixed(2)} bokuX=${g.boku.state.x.toFixed(2)} caught=${caught}`);
}

// (k) Peluk: Boku <= 1,2 m digendong, kecepatan Anya x0,75, turunkan -> follow, ditolak bila > 1,2 m
{
  const g = new Level2Logic(L);
  g.boku.state.x = g.player.x + 2.5;
  g.boku.hold();
  g.step(DT, I(), S({ hugPressed: true }));
  const rejectFar = !g.boku.isHugging;

  g.boku.state.x = g.player.x - 0.9;
  g.boku.state.mode = "follow";
  g.step(DT, I(), S({ hugPressed: true }));
  const accepted = g.boku.isHugging && g.pulse.muffled;

  const x0 = g.player.x;
  for (let i = 0; i < 60; i++) g.step(DT, I({ move: 1 }));
  const vxHug = g.player.vx;
  const dxHug = g.player.x - x0;

  g.step(DT, I(), S({ hugPressed: true }));
  const dropped = !g.boku.isHugging && g.boku.state.mode === "follow" && !g.pulse.muffled;
  for (let i = 0; i < 30; i++) g.step(DT, I());
  const x1 = g.player.x;
  for (let i = 0; i < 60; i++) g.step(DT, I({ move: 1 }));
  const vxFree = g.player.vx;
  const dxFree = g.player.x - x1;
  const ratioOk = Math.abs(vxHug / vxFree - BOKU_TUNE.hugSpeedK) < 0.02 && Math.abs(dxHug / dxFree - BOKU_TUNE.hugSpeedK) < 0.02;
  assertCheck("(k) peluk jarak, speed x0.75, dan turunkan", rejectFar && accepted && dropped && ratioOk, `far=${rejectFar} acc=${accepted} drop=${dropped} ratio=${(vxHug / vxFree).toFixed(3)}`);
}

// (l) Denyut deterministik: dua simulasi identik menghasilkan urutan ketahuan yang sama
{
  const runSeq = () => {
    const g = new Level2Logic(L);
    g.warpTo(2);
    const stamps: string[] = [];
    for (let i = 0; i < 15 / DT; i++) {
      g.step(DT, I({ move: g.player.x < 33 ? 1 : 0 }));
      for (const e of g.events) if (e === "caught" || e === "respawn") stamps.push(`${e}@${i}`);
      g.events.length = 0;
    }
    return stamps.join(",");
  };
  const a = runSeq();
  const b = runSeq();
  assertCheck("(l) denyut & pemindai deterministik", a.length > 0 && a === b && SCANNER_TUNE.caughtFreezeSec === 0.8, `seq=${a}`);
}

// (m) Jalan penuh x=2 -> 149 memakai peluk di segmen 2 selesai tanpa mati
{
  const g = new Level2Logic(L);
  let died = false;
  let whistledAfterDoor = false;
  let huggedInSeg2 = false;
  let unhuggedAfterSeg2 = false;
  for (let i = 0; i < 140 / DT; i++) {
    const needWaitDoor = g.player.x > 14.2 && g.player.x < 15.2 && g.puzzles.doors[0]!.open < 0.92;
    const whistle = !whistledAfterDoor && g.player.x > 19.8;
    if (whistle) whistledAfterDoor = true;
    const needWaitHug = !huggedInSeg2 && g.player.x >= 25.2 && Math.abs(g.boku.state.x - g.player.x) > BOKU_TUNE.hugRangeM;
    const wantHug = !huggedInSeg2 && g.player.x >= 25.2 && !needWaitHug;
    if (wantHug) huggedInSeg2 = true;
    const wantDrop = huggedInSeg2 && !unhuggedAfterSeg2 && g.player.x >= 55.5;
    if (wantDrop) unhuggedAfterSeg2 = true;
    g.step(DT, I({ move: needWaitDoor || needWaitHug ? 0 : 1, run: !huggedInSeg2 || unhuggedAfterSeg2 }), S({ whistlePressed: whistle, hugPressed: wantHug || wantDrop }));
    if (g.events.includes("drown") || g.events.includes("respawn") || g.events.includes("caught")) died = true;
    g.events.length = 0;
    if (g.finished) break;
  }
  const ok = !died && huggedInSeg2 && g.cp === 3 && g.finished && g.player.x >= 149;
  assertCheck("(m) jalan penuh x=2->149 dengan peluk di segmen 2", ok, `x=${g.player.x.toFixed(2)} cp=${g.cp} t=${g.time.toFixed(1)}s finished=${g.finished}`);
}

// (n) layoutDecor deterministik terhadap seed
{
  const cfg = L.decor!;
  const { exclusions, scanners } = buildDecorExclusions(L);
  const hash = (arr: readonly DecorPlacement[]) =>
    arr.map((p) => `${p.kind}:${p.variant}@${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`).join("|");
  const h1 = hash(layoutDecor(cfg, L.bounds, exclusions, 42, scanners));
  const h2 = hash(layoutDecor(cfg, L.bounds, exclusions, 42, scanners));
  const h3 = hash(layoutDecor(cfg, L.bounds, exclusions, 99, scanners));
  assertCheck("(n) layoutDecor deterministik terhadap seed", h1.length > 0 && h1 === h2 && h1 !== h3, `count=${layoutDecor(cfg, L.bounds, exclusions, 42, scanners).length}`);
}

// (o) Tidak ada placement di zona eksklusi, aturan Z terpenuhi, <= anggaran, dan x dalam 0..150
{
  const cfg = L.decor!;
  const { exclusions, scanners } = buildDecorExclusions(L);
  const items = layoutDecor(cfg, L.bounds, exclusions, cfg.seed, scanners);
  let badBounds = false;
  let badZ = false;
  let badExcl = false;
  for (const p of items) {
    if (p.x < 0 || p.x > 150) badBounds = true;
    if (p.z > -0.35 && p.y < DECOR_LAYOUT_TUNE.ceilBandMinY) badZ = true;
    const hw = Math.max(0.05, p.w * 0.5);
    for (const e of exclusions) {
      if (p.x + hw > e.x0 && p.x - hw < e.x1) badExcl = true;
    }
  }
  const underBudget = items.length <= DECOR_BUDGET.maxInstances;
  assertCheck("(o) eksklusi, kedalaman Z, batas X, dan anggaran dekor", !badBounds && !badZ && !badExcl && underBudget, `items=${items.length}/${DECOR_BUDGET.maxInstances} badExcl=${badExcl} badZ=${badZ}`);
}

// (p) Setiap zona tema punya pipeRun & graffiti sesuai tema, serta ketiga hint berada di posisi JSON
{
  const cfg = L.decor!;
  const { exclusions, scanners } = buildDecorExclusions(L);
  const items = layoutDecor(cfg, L.bounds, exclusions, cfg.seed, scanners);
  const themes: DecorTheme[] = ["servis", "selokan", "kandang", "gema", "pelarian"];
  let zonesOk = true;
  for (const th of themes) {
    const inTh = items.filter((p) => p.theme === th && !p.variant.startsWith("hint_"));
    const hasPipe = inTh.some((p) => p.kind === "pipeRun");
    const needGraf = THEME_DENSITIES[th].graffitiDensity > 0;
    const hasGraf = inTh.some((p) => p.kind === "graffiti");
    if (!hasPipe || (needGraf && !hasGraf)) zonesOk = false;
  }
  const hints = cfg.hints ?? [];
  const hintsOk = hints.every((h) =>
    items.some((p) => p.kind === "graffiti" && p.variant === h.kind && Math.abs(p.x - h.x) < 1e-4 && Math.abs(p.y - h.y) < 1e-4),
  );
  assertCheck("(p) kelengkapan tema zona & 3 hint tanpa kata", zonesOk && hintsOk && hints.length === 3, `zonesOk=${zonesOk} hintsOk=${hintsOk}`);
}
