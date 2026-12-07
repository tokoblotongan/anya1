// Pemuat & pembuang hijau #00FF00 asinkron untuk 3 lembar sprite penjaga -> satu atlas bersama.
import * as THREE from "three";
import { GUARD_TUNE, type GuardAnimKey, SENTRY_SPRITE_TUNE as ST } from "../levels/guardTune";

export type GuardFrame = { x: number; y: number; w: number; h: number; ox: number; oy: number };
export type GuardAtlasBase = {
  canvas: HTMLCanvasElement;
  sheetW: number;
  sheetH: number;
  ppm: number;
  anims: Record<GuardAnimKey, GuardFrame[]>;
  stats: { maxH: Record<GuardAnimKey, number>; atlasW: number; atlasH: number; chromaMs: number };
};
export type GuardAtlasData = {
  texture: THREE.CanvasTexture;
  sheetW: number;
  sheetH: number;
  ppm: number;
  anims: Record<GuardAnimKey, GuardFrame[]>;
  stats: GuardAtlasBase["stats"];
};

type RawCell = { sx: number; sy: number; sw: number; sh: number; ox: number; oy: number };
type ProcessedSheet = { key: GuardAnimKey; canvas: HTMLCanvasElement; cells: RawCell[]; maxH: number; scale: number };

let cachedAtlasPromise: Promise<GuardAtlasBase> | null = null;

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat ${url}`));
    img.src = url;
  });
}

function stripRightWhiteBorder(d: Uint8ClampedArray, w: number, h: number): number {
  let validW = w;
  while (validW > 1) {
    let whiteCnt = 0;
    const rows = Math.max(1, Math.floor(h / 4));
    for (let y = 0; y < h; y += 4) {
      const i = (y * w + validW - 1) * 4;
      if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) whiteCnt++;
    }
    if (whiteCnt >= rows * 0.9) validW--;
    else break;
  }
  return validW;
}

function chromaKeyAndMeasure(img: HTMLImageElement, key: GuardAnimKey, count: number, scaleMult: number): ProcessedSheet {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const cvs = document.createElement("canvas");
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const validW = stripRightWhiteBorder(d, w, h);
  const thr = ST.chromaThreshold, low = ST.chromaSoftLow, despill = ST.chromaDespill;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, b);
    const diff = g - mx;
    if (diff > thr) {
      d[i] = 10; d[i + 1] = 18; d[i + 2] = 26; d[i + 3] = 0; // warna mantel gelap pada piksel transparan agar tidak bleeding hijau
    } else if (diff >= low) {
      d[i + 3] = Math.round(((thr - diff) / Math.max(0.01, thr - low)) * d[i + 3]);
      d[i + 1] = Math.round(Math.min(g, mx) * 255);
    } else if (diff > despill) {
      d[i + 1] = Math.round(Math.min(g, mx) * 255);
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < validW - 1; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] === 0) continue;
      const nClear = d[i - 1] < 220 || d[i + 7] < 220 || d[i - w * 4 + 3] < 220 || d[i + w * 4 + 3] < 220;
      if (nClear && d[i + 1] > Math.max(d[i], d[i + 2])) d[i + 1] = Math.max(d[i], d[i + 2]);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const cellW = validW / count;
  const cuts: number[] = [0];
  let touched = false;
  for (let k = 1; k < count; k++) cuts.push(Math.round(k * cellW));
  cuts.push(validW);

  const findBox = (x0: number, x1: number) => {
    let minX = x1, maxX = x0 - 1, minY = h, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = x0; x < x1; x++) {
        if (d[(y * w + x) * 4 + 3] > 16) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    return { minX, maxX, minY, maxY };
  };

  for (let k = 0; k < count; k++) {
    const b = findBox(cuts[k], cuts[k + 1]);
    if (b.maxX >= b.minX && (b.minX <= cuts[k] + 1 || b.maxX >= cuts[k + 1] - 2)) touched = true;
  }
  if (touched) {
    console.warn(`[GUARD] kotak piksel pada lembar "${key}" menyentuh batas sel; menyelaraskan pemotongan ke celah antar-pose`);
    const colCnt = new Int32Array(validW);
    for (let x = 0; x < validW; x++) {
      let c = 0;
      for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 20) c++;
      colCnt[x] = c;
    }
    let firstX = 0; while (firstX < validW && colCnt[firstX] <= 1) firstX++;
    let lastX = validW - 1; while (lastX > firstX && colCnt[lastX] <= 1) lastX--;
    const span = Math.max(1, lastX - firstX + 1);
    for (let k = 1; k < count; k++) {
      const approx = Math.round(firstX + (span * k) / count);
      const rad = Math.round((span / count) * 0.44);
      let bestX = approx, bestV = 1e9;
      for (let x = Math.max(cuts[k - 1] + 24, approx - rad); x <= Math.min(lastX - 24, approx + rad); x++) {
        if (colCnt[x] < bestV || (colCnt[x] === bestV && Math.abs(x - approx) < Math.abs(bestX - approx))) {
          bestV = colCnt[x]; bestX = x;
        }
      }
      cuts[k] = bestX;
    }
  }

  const boxes = Array.from({ length: count }, (_, k) => findBox(cuts[k], cuts[k + 1]));
  const maxH = Math.max(1, ...boxes.map((b) => (b.maxY >= b.minY ? b.maxY - b.minY + 1 : 0)));
  const sheetGroundY = Math.max(0, ...boxes.map((b) => b.maxY));
  const cells: RawCell[] = boxes.map((b, k) => {
    if (b.maxX < b.minX) return { sx: cuts[k], sy: 0, sw: 4, sh: 4, ox: 2, oy: 3 };
    const sw = b.maxX - b.minX + 1, sh = b.maxY - b.minY + 1;
    const topEnd = b.minY + Math.max(1, Math.floor(sh * 0.5));
    let sumWX = 0, sumW = 0;
    for (let y = b.minY; y < topEnd; y++) {
      for (let x = b.minX; x <= b.maxX; x++) {
        const a = d[(y * w + x) * 4 + 3];
        if (a > 16) { sumWX += (x - b.minX) * a; sumW += a; }
      }
    }
    const ox = sumW > 0 ? Math.round(sumWX / sumW) : Math.round(sw * 0.5);
    const oy = sheetGroundY - b.minY;
    return { sx: b.minX, sy: b.minY, sw, sh, ox, oy };
  });

  const scale = (GUARD_TUNE.atlasTargetPx * scaleMult) / maxH;
  return { key, canvas: cvs, cells, maxH, scale };
}

async function buildGuardAtlasBase(): Promise<GuardAtlasBase> {
  const keys: GuardAnimKey[] = ["walk", "idle", "alert"];
  const imgs = await Promise.all(keys.map((k) => loadHtmlImage(GUARD_TUNE.sheets[k].path)));
  const t0 = performance.now();
  const sheets = keys.map((k, idx) => chromaKeyAndMeasure(imgs[idx], k, GUARD_TUNE.sheets[k].frames, GUARD_TUNE.sheets[k].scaleMult));
  const chromaMs = Math.round(performance.now() - t0);

  const pad = GUARD_TUNE.atlasPadPx;
  const rowWidths = sheets.map((s) => s.cells.reduce((acc, c) => acc + Math.max(2, Math.round(c.sw * s.scale)) + pad, pad));
  const rowHeights = sheets.map((s) => Math.max(2, ...s.cells.map((c) => Math.max(2, Math.round(c.sh * s.scale)))));
  const sheetW = Math.min(2048, Math.max(256, ...rowWidths));
  let curY = pad;
  const anims = {} as Record<GuardAnimKey, GuardFrame[]>;
  const placements: { src: HTMLCanvasElement; c: RawCell; dx: number; dy: number; dw: number; dh: number }[] = [];

  for (let r = 0; r < sheets.length; r++) {
    const s = sheets[r];
    let curX = pad, rowMaxH = 0;
    anims[s.key] = [];
    for (const c of s.cells) {
      const dw = Math.max(2, Math.round(c.sw * s.scale));
      const dh = Math.max(2, Math.round(c.sh * s.scale));
      if (curX + dw + pad > sheetW) { curX = pad; curY += rowMaxH + pad; rowMaxH = 0; }
      placements.push({ src: s.canvas, c, dx: curX, dy: curY, dw, dh });
      anims[s.key].push({ x: curX, y: curY, w: dw, h: dh, ox: Math.round(c.ox * s.scale), oy: Math.round(c.oy * s.scale) });
      curX += dw + pad;
      rowMaxH = Math.max(rowMaxH, dh);
    }
    curY += Math.max(rowMaxH, rowHeights[r]) + pad;
  }

  const sheetH = Math.pow(2, Math.ceil(Math.log2(Math.max(16, curY))));
  const canvas = document.createElement("canvas");
  canvas.width = sheetW;
  canvas.height = sheetH;
  const actx = canvas.getContext("2d")!;
  actx.imageSmoothingEnabled = true;
  actx.imageSmoothingQuality = "high";
  for (const p of placements) {
    actx.drawImage(p.src, p.c.sx, p.c.sy, p.c.sw, p.c.sh, p.dx, p.dy, p.dw, p.dh);
  }
  for (const s of sheets) { s.canvas.width = 0; s.canvas.height = 0; }

  const ppm = GUARD_TUNE.atlasTargetPx / GUARD_TUNE.guardHeightM;
  return {
    canvas, sheetW, sheetH, ppm, anims,
    stats: { maxH: { walk: sheets[0].maxH, idle: sheets[1].maxH, alert: sheets[2].maxH }, atlasW: sheetW, atlasH: sheetH, chromaMs },
  };
}

export async function ensureGuardAtlasBase(): Promise<GuardAtlasBase> {
  if (cachedAtlasPromise) {
    const existing = await cachedAtlasPromise.catch(() => null);
    if (existing && existing.canvas.width > 0) return existing;
    cachedAtlasPromise = null;
  }
  cachedAtlasPromise = buildGuardAtlasBase();
  return cachedAtlasPromise;
}

export async function loadGuardAtlas(): Promise<GuardAtlasData> {
  const base = await ensureGuardAtlasBase();
  const texture = new THREE.CanvasTexture(base.canvas);
  texture.premultiplyAlpha = true;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return { texture, sheetW: base.sheetW, sheetH: base.sheetH, ppm: base.ppm, anims: base.anims, stats: base.stats };
}

export async function acquireGuardSrgbAtlas(): Promise<GuardAtlasData> {
  const base = await ensureGuardAtlasBase();
  const texture = new THREE.CanvasTexture(base.canvas);
  texture.premultiplyAlpha = false;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, sheetW: base.sheetW, sheetH: base.sheetH, ppm: base.ppm, anims: base.anims, stats: base.stats };
}
