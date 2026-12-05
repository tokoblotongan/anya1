// tools/sliceAndPackAnya.mjs
// Jalankan: node tools/sliceAndPackAnya.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SHEET_CANDIDATES = ['raw_sprites/anya/anya_sheet.png', 'raw_sprites/anya_sheet.png'];
const SHEET_SRC = SHEET_CANDIDATES.find((p) => fs.existsSync(p)) ?? SHEET_CANDIDATES[0];
const OUT_DIR = 'public/assets/atlas';
const OUT_JSON = 'src/data/anyaAtlas.json';
const PPM = 128;
const STAND_HEIGHT_M = 1.36;
const TARGET_STAND_PX = Math.round(STAND_HEIGHT_M * PPM); // 174 px

// Urutan 10 pose sesuai baris atas (0..4) dan baris bawah (5..9), skala seragam 1:1 (scaleX === scaleY)
const POSE_ORDER = [
  { anim: 'anya_idle',   dur: 0.28 },
  { anim: 'anya_walk',   dur: 0.13 },
  { anim: 'anya_walk',   dur: 0.13 },
  { anim: 'anya_run',    dur: 0.09 },
  { anim: 'anya_crouch', dur: 0.20, targetHeightM: 0.85 },
  { anim: 'anya_crawl',  dur: 0.14, targetHeightM: 0.56 },
  { anim: 'anya_crawl',  dur: 0.14, targetHeightM: 0.56 },
  { anim: 'anya_jump',   dur: 0.15 },
  { anim: 'anya_push',   dur: 0.15 },
  { anim: 'anya_climb',  dur: 0.16 },
];

const isBgPixel = (data, p) => {
  const i = p * 4;
  const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
  if (a < 25) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  return minC > 224 && (maxC - minC) < 22;
};

async function extractSprites(srcPath) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  // 1. Flood-fill dari keempat tepi luar untuk menghapus HANYA latar belakang putih luar
  const trySeed = (p) => {
    if (!bgMask[p] && isBgPixel(data, p)) {
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < w; x++) { trySeed(x); trySeed((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { trySeed(y * w); trySeed(y * w + (w - 1)); }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur / w) | 0;
    if (cx > 0) trySeed(cur - 1);
    if (cx + 1 < w) trySeed(cur + 1);
    if (cy > 0) trySeed(cur - w);
    if (cy + 1 < h) trySeed(cur + w);
  }

  // Tandai ring 2 px terluar yang berbatasan langsung dengan bgMask
  const nearBg = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p]) continue;
    const cx = p % w, cy = (p / w) | 0;
    const d1 = (cx > 0 && bgMask[p - 1]) || (cx + 1 < w && bgMask[p + 1]) || (cy > 0 && bgMask[p - w]) || (cy + 1 < h && bgMask[p + w]);
    if (d1) nearBg[p] = 1;
  }
  for (let p = 0; p < w * h; p++) {
    if (bgMask[p] || nearBg[p]) continue;
    const cx = p % w, cy = (p / w) | 0;
    const d2 = (cx > 0 && nearBg[p - 1] === 1) || (cx + 1 < w && nearBg[p + 1] === 1) || (cy > 0 && nearBg[p - w] === 1) || (cy + 1 < h && nearBg[p + w] === 1);
    if (d2) nearBg[p] = 2;
  }

  // 1b. Defringe: hard-cut piksel tepi putih (r,g,b > 160) & isi piksel transisi tepi dengan tinta gelap #1A1618
  const mask = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (bgMask[p]) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; continue; }

    let r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (nearBg[p] > 0) {
      const minC = Math.min(r, g, b), maxC = Math.max(r, g, b);
      if (minC > 135 && maxC - minC < 28) {
        const lum = (r + g + b) / 3;
        a = Math.max(0, Math.min(255, Math.round(((228 - lum) / 108) * 255)));
      }
    }

    if (a < 245) {
      if (r > 160 && g > 160 && b > 160) {
        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
        continue;
      }
      // Isi piksel transisi tepi dengan warna garis tinta gelap #1A1618 sebelum premultiply alpha
      r = 0x1A; g = 0x16; b = 0x18;
    }

    if (a >= 25) mask[p] = 1;
    const af = a / 255;
    data[i] = Math.round(r * af);
    data[i + 1] = Math.round(g * af);
    data[i + 2] = Math.round(b * af);
    data[i + 3] = a;
  }

  // 2. Deteksi bounding box tiap pose dengan flood-fill BFS
  const visited = new Uint8Array(w * h);
  const boxes = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;

      let bhHead = 0, bhTail = 0;
      queue[bhTail++] = start;
      visited[start] = 1;
      let minX = x, maxX = x, minY = y, maxY = y;

      while (bhHead < bhTail) {
        const cur = queue[bhHead++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -4; dy <= 4; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -4; dx <= 4; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const np = ny * w + nx;
            if (mask[np] && !visited[np]) {
              visited[np] = 1;
              queue[bhTail++] = np;
            }
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw > 30 && bh > 30) boxes.push({ minX, minY, bw, bh });
    }
  }

  // 3. Urutkan baris atas dulu (berdasarkan titik tengah Y), lalu kiri ke kanan
  const midY = h * 0.5;
  boxes.sort((a, b) => {
    const rowA = a.minY + a.bh * 0.5 < midY ? 0 : 1;
    const rowB = b.minY + b.bh * 0.5 < midY ? 0 : 1;
    return rowA !== rowB ? rowA - rowB : a.minX - b.minX;
  });

  const sprites = [];
  for (const box of boxes) {
    const buf = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .extract({ left: box.minX, top: box.minY, width: box.bw, height: box.bh })
      .png()
      .toBuffer();
    sprites.push({ buffer: buf, w: box.bw, h: box.bh });
  }
  return sprites;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const sprites = await extractSprites(SHEET_SRC);
  if (sprites.length < POSE_ORDER.length) {
    throw new Error(`Hanya terdeteksi ${sprites.length} pose, seharusnya ${POSE_ORDER.length}.`);
  }

  const baseScale = TARGET_STAND_PX / sprites[0].h;
  const PAD = 4;
  const SHEET_W = 1024;
  let curX = PAD, curY = PAD, rowH = 0;
  const composites = [];
  const anims = {};

  for (let i = 0; i < POSE_ORDER.length; i++) {
    const sp = sprites[i];
    const meta = POSE_ORDER[i];
    // Skala seragam 1:1 (scaleX === scaleY) agar proporsi kepala dan tubuh alami tanpa distorsi
    const scale = meta.targetHeightM ? Math.round(meta.targetHeightM * PPM) / sp.h : baseScale;
    const rw = Math.max(2, Math.round(sp.w * scale));
    const rh = Math.max(2, Math.round(sp.h * scale));
    const resized = await sharp(sp.buffer).resize(rw, rh, { kernel: 'lanczos3' }).toBuffer();

    if (curX + rw + PAD > SHEET_W) {
      curX = PAD;
      curY += rowH + PAD;
      rowH = 0;
    }

    // Format 6 angka atlas.ts: [x, y, w, h, ox, oy]
    const ox = Math.round(rw * 0.5);
    const oy = rh - 1;
    if (!anims[meta.anim]) {
      anims[meta.anim] = { sheet: 'anya', ppm: PPM, dur: meta.dur, frames: [] };
    }
    anims[meta.anim].frames.push([curX, curY, rw, rh, ox, oy]);

    composites.push({ input: resized, left: curX, top: curY });
    curX += rw + PAD;
    rowH = Math.max(rowH, rh);
  }

  const sheetH = Math.pow(2, Math.ceil(Math.log2(curY + rowH + PAD)));
  const fullPath = path.join(OUT_DIR, 'anya.webp');

  await sharp({
    create: { width: SHEET_W, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(fullPath);

  await sharp(fullPath)
    .resize(SHEET_W >> 1, sheetH >> 1)
    .webp({ quality: 86, alphaQuality: 100 })
    .toFile(path.join(OUT_DIR, 'anya@half.webp'));

  const atlasJson = {
    sheets: { anya: { w: SHEET_W, h: sheetH } },
    heights: { anya: STAND_HEIGHT_M },
    strides: { anya_walk: 0.92, anya_run: 1.65, anya_crawl: 0.55 },
    anims,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(atlasJson, null, 2));
  console.log(`Berhasil mengemas ${POSE_ORDER.length} pose ke ${fullPath} (${SHEET_W}x${sheetH}) & ${OUT_JSON}`);
}

main();
