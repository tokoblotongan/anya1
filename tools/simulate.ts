// Uji headless: bot memainkan Level 1 dari awal sampai gerbang tertutup.
// Jalankan: npx tsx tools/simulate.ts
import level from "../src/levels/lv1_hujan_di_pagar.json";
import type { LevelData } from "../src/levels/LevelSchema";
import { assertLevelData } from "../src/levels/LevelSchema";
import { Level1Logic } from "../src/scenes/Level1Logic";
import { searchlightSpotX } from "../src/scenes/Detection";
import type { PlayerInput } from "../src/scenes/PlayerController";
import { runTerrainSelfTests } from "../src/levels/terrainSelfTest";

const L = assertLevelData(level as LevelData);
const DT = 1 / 120;

function run(label: string, setup: (g: Level1Logic) => void, bot: (g: Level1Logic) => PlayerInput, until: (g: Level1Logic) => boolean, maxSec = 240) {
  const g = new Level1Logic(L);
  setup(g);
  const log: string[] = [];
  for (let i = 0; i < maxSec / DT; i++) {
    g.step(DT, bot(g));
    for (const e of g.events) if (e !== "jump" && e !== "land") log.push(`${g.time.toFixed(1)}s ${e} x=${g.player.x.toFixed(1)}`);
    const done = until(g);
    g.events.length = 0;
    if (done) {
      console.log(`✔ ${label} (${g.time.toFixed(1)}s)`, log.slice(-8).join(" | "));
      return g;
    }
  }
  console.log(`✘ ${label} x=${g.player.x.toFixed(2)} y=${g.player.y.toFixed(2)} pose=${g.player.pose}`, log.slice(-10).join(" | "));
  process.exitCode = 1;
  return g;
}
const I = (o: Partial<PlayerInput>): PlayerInput => ({ move: 0, run: false, crouch: false, jumpPressed: false, actionPressed: false, ...o });

// 1. Pagar: jalan tegak terhalang, merangkak lolos
run("pagar menghalangi jalan tegak", () => {}, () => I({ move: 1 }), (g) => g.time > 12 && g.player.x < 22 && g.player.x > 21.5, 14);
run("merangkak di celah pagar", () => {}, (g) => I({ move: 1, crouch: g.player.x > 20 && g.player.x < 23 }), (g) => g.player.x > 26, 20);

// 2. Parit: jalan+lompat jatuh, lari+lompat lolos
run("lompat sambil jalan jatuh ke parit", (g) => g.warpTo(0), (g) => I({ move: 1, crouch: g.player.x > 20 && g.player.x < 23, jumpPressed: g.player.x > 40.9 && g.player.x < 41.2 }), (g) => g.events.includes("drown"), 30);
run("lompat sambil lari melewati parit", (g) => (g.player.x = 30), (g) => I({ move: 1, run: true, jumpPressed: g.player.x > 40.5 && g.player.x < 40.9 }), (g) => g.player.x > 46 && g.player.grounded, 10);

// 3. Lampu sorot: berdiri di tengah halaman = tertangkap
run("berdiri di bawah sapuan lampu tertangkap", (g) => (g.player.x = 76.5), () => I({}), (g) => g.events.includes("caught"), 20);

// 4–5. Bot penuh dari checkpoint 1 sampai selesai
const hides = L.props.filter((p) => p.hideSpot || p.crawlUnderClearance !== undefined).filter((p) => p.x > 60 && p.x < 104);
function safeAhead(g: Level1Logic, fromX: number, toX: number): boolean {
  // aman bila sorotan tidak akan menyentuh [fromX,toX] selama waktu tempuh
  const l = L.searchlights[0];
  const dur = (toX - fromX) / 4.6 + 0.4;
  for (let t = 0; t < dur; t += 0.05) {
    const sx = searchlightSpotX(l, g.time + t);
    const px = fromX + (toX - fromX) * Math.min(1, t / (dur - 0.4));
    if (Math.abs(sx - px) < l.spotRadius + 0.6) return false;
  }
  return true;
}
function bot(g: Level1Logic): PlayerInput {
  const p = g.player;
  const x = p.x;
  if (x < 58) return I({ move: 1, run: true, jumpPressed: x > 40.5 && x < 40.9 });
  if (x < 103) {
    const cur = hides.find((h) => x >= h.x && x <= h.x + h.w);
    const next = hides.find((h) => h.x > x + 0.1);
    const goal = next ? next.x + Math.min(next.w / 2, 0.7) : 104;
    if (cur?.kind === "truck" || (next?.kind === "truck" && x > next.x - 1.6)) return I({ move: 1, crouch: true });
    if ((cur || x < 60) && !safeAhead(g, x, goal)) return I({ crouch: !!cur });
    return I({ move: 1, run: true });
  }
  const crate = g.crates[0];
  if (crate.x1 < 115.9) return I({ move: 1 }); // dorong peti ke dinding gudang
  if (p.y < 1 && x < crate.x0 + 0.3) return I({ move: 1, jumpPressed: p.grounded });
  if (p.y < 2.9 && x < 116.6) return I({ move: 1, jumpPressed: p.grounded });
  if (p.y > 2.9 && x < 127.5) return I({ move: 1 });
  if (p.y > 2.9 && x < 129) {
    const s = g.sentries[0];
    return s.dir === 1 && s.x > 133 && s.wait <= 0 ? I({ move: 1 }) : I({});
  }
  if (!g.dog.free) {
    const s = g.sentries[0];
    const behind = s.dir === -1 && s.x < x - 2;
    if (behind) return Math.abs(x - 146.85) < 0.9 ? I({ actionPressed: true }) : I({ move: Math.sign(146.85 - x) });
    const hs = L.props.filter((h) => h.hideSpot && h.x > 128 && h.x < 150);
    const h = hs.reduce((a, c) => (Math.abs(c.x + c.w / 2 - x) < Math.abs(a.x + a.w / 2 - x) ? c : a));
    const hx = h.x + h.w / 2;
    return Math.abs(hx - x) < 0.3 ? I({ crouch: true }) : I({ move: Math.sign(hx - x) });
  }
  if (p.frozen > 0) return I({});
  if (x < 170) {
    const l = L.searchlights[1];
    const cur = L.props.find((h) => h.hideSpot && x >= h.x && x <= h.x + h.w && h.x > 150);
    const sx = searchlightSpotX(l, g.time);
    const sx2 = searchlightSpotX(l, g.time + 1.2);
    if (cur && (Math.abs(sx - (x + 3)) < 4 || Math.abs(sx2 - (x + 3)) < 4)) return I({ crouch: true });
    return I({ move: 1, run: true });
  }
  if (g.gateState === "locked") return Math.abs(x - 171.85) < 1.2 ? I({ actionPressed: true }) : I({ move: 1 });
  if (g.gateState === "opening") return I({});
  return I({ move: 1, run: true });
}
const full = run("bot penuh: cp1 → selesai", (g) => g.warpTo(1), bot, (g) => g.finished, 400);
console.log("  checkpoint akhir:", full.cp, "anjing bebas:", full.dog.free, "gerbang:", full.gateState);
for (const r of runTerrainSelfTests(L)) {
  console.log(`${r.pass ? "✔" : "✘"} terrain ${r.name}: ${r.detail}`);
  if (!r.pass) process.exitCode = 1;
}
