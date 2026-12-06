// tools/sliceAndPackWolf.mjs
// Membaca strip PNG serigala di raw_sprites/anya/, flood-fill latar luar,
// defringe + color bleed #1A1618, lalu kemas ke public/assets/atlas/wolf.webp & src/data/wolfAtlas.json.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const RAW_DIR = 'raw_sprites/anya';
const OUT_DIR = 'public/assets/atlas';
const OUT_JSON = 'src/data/wolfAtlas.json';
const PPM = 128;
const WOLF_STAND_M = 0.78;
const TARGET_STAND_PX = Math.round(WOLF_STAND_M * PPM); // 100 px

const STRIP_SPECS = [
  { key: 'patrol', file: 'wolf_patrol_run.png', targetM: 0.78, refIdx: 0 },
  { key: 'front',  file: 'wolf_fence_front.png', targetM: 0.76, refIdx: 0 },
  { key: 'lunge',  file: 'wolf_fence_lunge.png', targetM: 0.78, refIdx: 0 },
  { key: 'leap',   file: 'wolf_roof_leap.png', targetM: 0.78, refIdx: 0 },
];

const isBgPixel = (data, p) => {
  const i = p * 4;
  const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
  if (a < 25) return true;
  return Math.min(r, g, b) > 224 && (Math.max(r, g, b) - Math.min(r, g, b)) < 22;
};

async function extractFrames(srcPath) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const trySeed = (p) => {
    if (!bgMask[p] && isBgPixel(data, p)) { bgMask[p] = 1; queue[tail++] = p; }
  };
  for (let x = 0; x < w; x++) { trySeed(x); trySeed((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { trySeed(y * w); trySeed(y * w + (w - 1)); }
  while (head < tail) {
    const c = queue[head++], cx = c % w, cy = (c / w) | 0;
    if (cx > 0) trySeed(c - 1);
    if (cx + 1 < w) trySeed(c + 1);
    if (cy > 0) trySeed(c - w);
    if (cy + 1 < h) trySeed(c + w);
  }

  const nearBg = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p]) continue;
    const cx = p % w, cy = (p / w) | 0;
    if ((cx > 0 && bgMask[p - 1]) || (cx + 1 < w && bgMask[p + 1]) || (cy > 0 && bgMask[p - w]) || (cy + 1 < h && bgMask[p + w])) {
      nearBg[p] = 1;
    }
  }
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p] || nearBg[p]) continue;
    const cx = p % w, cy = (p / w) | 0;
    if ((cx > 0 && nearBg[p - 1] === 1) || (cx + 1 < w && nearBg[p + 1] === 1) || (cy > 0 && nearBg[p - w] === 1) || (cy + 1 < h && nearBg[p + w] === 1)) {
      nearBg[p] = 2;
    }
  }

  const mask = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (bgMask[p]) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }
    let r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (nearBg[p] > 0 && Math.min(r, g, b) > 135 && Math.max(r, g, b) - Math.min(r, g, b) < 28) {
      a = Math.max(0, Math.min(255, Math.round(((228 - (r + g + b) / 3) / 108) * 255)));
    }
    if (a < 245) {
      if (r > 160 && g > 160 && b > 160) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }
      r = 0x1A; g = 0x16; b = 0x18;
    }
    if (a >= 25) mask[p] = 1;
    const af = a / 255;
    data[i] = Math.round(r * af);
    data[i + 1] = Math.round(g * af);
    data[i + 2] = Math.round(b * af);
    data[i + 3] = a;
  }

  const compId = new Int32Array(w * h);
  const boxes = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (!mask[start] || compId[start]) continue;
      const id = boxes.length + 1;
      let bhHead = 0, bhTail = 0;
      queue[bhTail++] = start;
      compId[start] = id;
      let minX = x, maxX = x, minY = y, maxY = y;
      while (bhHead < bhTail) {
        const cur = queue[bhHead++], cx = cur % w, cy = (cur / w) | 0;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (let dy = -4; dy <= 4; dy++) {
          const ny = cy + dy; if (ny < 0 || ny >= h) continue;
          for (let dx = -4; dx <= 4; dx++) {
            const nx = cx + dx; if (nx < 0 || nx >= w) continue;
            const np = ny * w + nx;
            if (mask[np] && !compId[np]) { compId[np] = id; queue[bhTail++] = np; }
          }
        }
      }
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (bw > 30 && bh > 30) boxes.push({ id, minX, minY, bw, bh });
    }
  }

  const avgH = boxes.reduce((s, b) => s + b.bh, 0) / Math.max(1, boxes.length);
  boxes.sort((a, b) => (a.minY + a.bh * 0.5) - (b.minY + b.bh * 0.5));
  let rowIdx = 0, rowCy = boxes[0] ? boxes[0].minY + boxes[0].bh * 0.5 : 0;
  for (const b of boxes) {
    const cy = b.minY + b.bh * 0.5;
    if (cy - rowCy > avgH * 0.6) { rowIdx++; rowCy = cy; }
    b.row = rowIdx;
  }
  boxes.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.minX - b.minX));

  const frames = [];
  for (const box of boxes) {
    const raw = Buffer.alloc(box.bw * box.bh * 4);
    for (let ly = 0; ly < box.bh; ly++) {
      for (let lx = 0; lx < box.bw; lx++) {
        const p = (box.minY + ly) * w + (box.minX + lx);
        if (compId[p] !== box.id) continue;
        const si = p * 4, di = (ly * box.bw + lx) * 4;
        raw[di] = data[si]; raw[di + 1] = data[si + 1]; raw[di + 2] = data[si + 2]; raw[di + 3] = data[si + 3];
      }
    }
    const buffer = await sharp(raw, { raw: { width: box.bw, height: box.bh, channels: 4 } }).png().toBuffer();
    frames.push({ buffer, w: box.bw, h: box.bh });
  }
  return frames;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const avail = STRIP_SPECS.map((s) => path.join(RAW_DIR, s.file)).find((p) => fs.existsSync(p));
  if (!avail) throw new Error('Tidak ada sprite serigala di raw_sprites/anya/.');

  const PAD = 4, SHEET_W = 1024;
  let curX = PAD, curY = PAD, rowH = 0, total = 0;
  const composites = [], packed = {};

  for (const spec of STRIP_SPECS) {
    const src = path.join(RAW_DIR, spec.file);
    const frames = await extractFrames(fs.existsSync(src) ? src : avail);
    const refH = frames[Math.min(spec.refIdx, frames.length - 1)]?.h || 100;
    const scale = Math.round(spec.targetM * PPM) / refH;
    packed[spec.key] = [];
    for (const sp of frames) {
      const rw = Math.max(2, Math.round(sp.w * scale));
      const rh = Math.max(2, Math.round(sp.h * scale));
      const resized = await sharp(sp.buffer).resize(rw, rh, { kernel: 'lanczos3' }).toBuffer();
      if (curX + rw + PAD > SHEET_W) { curX = PAD; curY += rowH + PAD; rowH = 0; }
      packed[spec.key].push([curX, curY, rw, rh, Math.round(rw * 0.5), rh - 1]);
      composites.push({ input: resized, left: curX, top: curY });
      curX += rw + PAD;
      rowH = Math.max(rowH, rh);
      total++;
    }
  }

  const sheetH = Math.pow(2, Math.ceil(Math.log2(curY + rowH + PAD)));
  const fullPath = path.join(OUT_DIR, 'wolf.webp');
  await sharp({ create: { width: SHEET_W, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(composites)
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(fullPath);
  await sharp(fullPath).resize(SHEET_W >> 1, sheetH >> 1).webp({ quality: 86, alphaQuality: 100 }).toFile(path.join(OUT_DIR, 'wolf@half.webp'));

  const anims = {
    wolf_patrol:      { sheet: 'wolf', ppm: PPM, dur: 0.14,  frames: packed.patrol },
    wolf_run:         { sheet: 'wolf', ppm: PPM, dur: 0.085, frames: packed.patrol },
    wolf_fence_front: { sheet: 'wolf', ppm: PPM, dur: 0.11,  frames: packed.front },
    wolf_fence_lunge: { sheet: 'wolf', ppm: PPM, dur: 0.11,  frames: packed.lunge },
    wolf_roof_leap:   { sheet: 'wolf', ppm: PPM, dur: 0.11,  frames: packed.leap },
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify({
    sheets: { wolf: { w: SHEET_W, h: sheetH } },
    heights: { wolf: WOLF_STAND_M },
    strides: { wolf_patrol: 1.45, wolf_run: 1.45 },
    anims,
  }, null, 2));
  console.log(`Berhasil mengemas ${total} frame serigala (${TARGET_STAND_PX}px @ ${PPM}ppm) ke ${fullPath} (${SHEET_W}x${sheetH}) & ${OUT_JSON}`);
}

main();
