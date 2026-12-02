// Pelukis tekstur hutan 2D berlapis: kanvas murni (tanpa three) → bisa diuji tanpa WebGL.
// Satu lapis = deretan batang ramping + dahan mati + akar + rumput, putih di atas transparan;
// warna diberi oleh material. Lapis jauh diburamkan secara prosedural (tanpa ctx.filter, aman di Safari).
import { FOREST_TUNE } from "../levels/levelConfig";

export type LayerSpec = {
  p: number; // faktor paralaks (1 = sebidang dengan Anya, makin kecil makin jauh)
  hex: string;
  tileM: number; // lebar satu ubin (meter tampak); rasionya sama dengan kanvas
  trunks: number;
  wPx: [number, number]; // tebal batang di dasar (piksel kanvas), turunan dari wM
  wM: [number, number]; // tebal batang di dasar (meter DUNIA)
  branches: number;
  grass: number;
  seed: number;
  blur: number; // faktor turun-skala untuk blur (1 = tajam)
  fogMix: number; // 0..1 campuran warna ke warna kabut
};

export const CW = 1024;
export const CH = 576;
export const VIEW_H = 15.4; // tinggi bidang hutan (meter tampak)
export const PX_PER_M = CH / VIEW_H; // ≈ 37,4 piksel per meter tampak
export const TILE_M = (VIEW_H * CW) / CH; // ≈ 27,4 m: rasio ubin = rasio kanvas 1024:576 (tak ada peregangan)

/** Dari depan (gelap, tajam) ke belakang (pucat, buram). Angka ada di FOREST_TUNE. */
export const SPECS: LayerSpec[] = FOREST_TUNE.layers.map((t) => ({
  p: t.p, hex: t.hex, tileM: TILE_M, trunks: t.trunks, wM: t.widthM,
  wPx: [t.widthM[0] * PX_PER_M * t.p, t.widthM[1] * PX_PER_M * t.p] as [number, number],
  branches: t.branches, grass: t.grass, seed: t.seed, blur: t.blur, fogMix: t.fogMix,
}));

type Ctx = CanvasRenderingContext2D;
const mk = (s0: number) => {
  let s = (Math.floor(s0) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const newCanvas = (w: number, h: number): HTMLCanvasElement => {
  const k = document.createElement("canvas");
  k.width = w;
  k.height = h;
  return k;
};

export function paintLayer(spec: LayerSpec, c: HTMLCanvasElement = document.createElement("canvas")): HTMLCanvasElement {
  c.width = CW;
  c.height = CH;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  g.lineCap = "round";
  g.lineJoin = "round";
  const top = mk(spec.seed * 7919);
  const sc = 0.5 + 0.5 * spec.p; // dahan lebih pendek di lapis jauh
  const wrap = (fn: (dx: number) => void) => { fn(-CW); fn(0); fn(CW); }; // ubin menyambung mulus
  for (let i = 0; i < spec.trunks; i++) {
    const es = top() * 1e9;
    const x0 = ((i + 0.5 + (top() - 0.5) * 0.7) / spec.trunks) * CW;
    const wb = spec.wPx[0] + top() * (spec.wPx[1] - spec.wPx[0]);
    const tilt = top() < FOREST_TUNE.tiltChance ? 170 : 36; // sebagian batang miring kuat
    wrap((dx) => trunk(g, mk(es), x0 + dx, wb, spec.branches, sc, tilt));
  }
  for (let i = 0; i < spec.grass; i++) {
    const es = top() * 1e9;
    const x = top() * CW;
    wrap((dx) => clump(g, mk(es), x + dx));
  }
  if (spec.blur > 1.05) blurTile(c, spec.blur);
  return c;
}

/** Blur tanpa ctx.filter: ubin diulang 3× agar tepinya menyambung, turun-skala lalu naik-skala, ambil bagian tengah. */
function blurTile(c: HTMLCanvasElement, f: number): void {
  const wide = newCanvas(CW * 3, CH);
  const wg = wide.getContext("2d")!;
  for (let i = 0; i < 3; i++) wg.drawImage(c, i * CW, 0);
  const small = newCanvas(Math.max(8, Math.round((CW * 3) / f)), Math.max(8, Math.round(CH / f)));
  const sg = small.getContext("2d")!;
  sg.imageSmoothingEnabled = true;
  sg.imageSmoothingQuality = "high";
  sg.drawImage(wide, 0, 0, small.width, small.height);
  wg.clearRect(0, 0, wide.width, wide.height);
  wg.imageSmoothingEnabled = true;
  wg.imageSmoothingQuality = "high";
  wg.drawImage(small, 0, 0, wide.width, wide.height);
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, CW, CH);
  g.drawImage(wide, CW, 0, CW, CH, 0, 0, CW, CH);
}

function trunk(g: Ctx, r: () => number, x0: number, wb: number, nb: number, sc: number, tilt: number): void {
  const segs = 9, lean = (r() - 0.5) * tilt, ph = r() * 6;
  const L: number[][] = [], R: number[][] = [], pts: number[][] = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const y = CH + 4 - t * (CH + 30);
    const cx = x0 + lean * t + Math.sin(t * 5 + ph) * 3;
    const w = wb * (1 - 0.5 * t) * (1 + (r() - 0.5) * 0.08);
    L.push([cx - w / 2, y]);
    R.push([cx + w / 2, y]);
    pts.push([cx, y, w]);
  }
  g.beginPath();
  g.moveTo(L[0]![0]!, L[0]![1]!);
  for (const p of L) g.lineTo(p[0]!, p[1]!);
  for (let k = R.length - 1; k >= 0; k--) g.lineTo(R[k]![0]!, R[k]![1]!);
  g.closePath();
  g.fill();
  roots(g, r, x0, wb);
  for (let b = 0; b < nb + 1; b++) { // dahan mati, jelas dan bersiku
    const idx = Math.min(segs, Math.round((0.16 + r() * 0.5) * segs));
    const [bx, by, bw] = pts[idx]!;
    const side = r() < 0.5 ? -1 : 1;
    branch(g, r, bx!, by!, side * (0.45 + r() * 0.8), (90 + r() * 170 + wb) * sc, Math.max(2.2, bw! * 0.32), 2);
  }
}

/** Akar penopang: lengkung dari batang ke tanah, menyebar ke dua sisi. */
function roots(g: Ctx, r: () => number, x0: number, wb: number): void {
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, len = wb * (1.2 + r() * 1.8), h = 8 + r() * 18;
    g.lineWidth = Math.max(2, wb * 0.28);
    g.beginPath();
    g.moveTo(x0 + side * wb * 0.15, CH - h * 1.2);
    g.quadraticCurveTo(x0 + side * len * 0.35, CH - h * 0.4, x0 + side * len, CH + 3);
    g.stroke();
  }
}

function branch(g: Ctx, r: () => number, x: number, y: number, ang: number, len: number, w: number, depth: number): void {
  const n = 5;
  let px = x, py = y, a = ang;
  for (let k = 0; k < n; k++) {
    const nx = px + (Math.sin(a) * len) / n;
    const ny = py - (Math.cos(a) * len) / n;
    g.lineWidth = Math.max(1.5, w * (1 - k / n));
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(nx, ny);
    g.stroke();
    if (depth > 0 && (k === 1 || k === 3)) branch(g, r, nx, ny, a + (r() - 0.5) * 1.8, len * 0.45, w * 0.5, depth - 1);
    px = nx; py = ny; a += (r() - 0.5) * 0.6; // tekukan lebih tajam = ranting mati
  }
}

function clump(g: Ctx, r: () => number, x: number): void {
  const n = 4 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const h = 14 + r() * 32, bend = (r() - 0.5) * 26, xb = x + (r() - 0.5) * 40;
    g.beginPath();
    g.moveTo(xb - 2, CH + 2);
    g.quadraticCurveTo(xb + bend * 0.5, CH - h * 0.6, xb + bend, CH - h);
    g.quadraticCurveTo(xb + bend * 0.5 + 2, CH - h * 0.5, xb + 3, CH + 2);
    g.fill();
  }
  if (r() < 0.5) {
    g.beginPath();
    g.ellipse(x, CH + 2, 22 + r() * 40, 8 + r() * 14, 0, 0, Math.PI * 2);
    g.fill();
  }
}
