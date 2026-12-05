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

// Urutan 10 pose sesuai baris atas (0..4) dan baris bawah (5..9)
const POSE_ORDER = [
  { anim: 'anya_idle',   dur: 0.28 },
  { anim: 'anya_walk',   dur: 0.13 },
  { anim: 'anya_walk',   dur: 0.13 },
  { anim: 'anya_run',    dur: 0.09 },
  { anim: 'anya_crouch', dur: 0.20 },
  { anim: 'anya_crawl',  dur: 0.14 },
  { anim: 'anya_crawl',  dur: 0.14 },
  { anim: 'anya_jump',   dur: 0.15 },
  { anim: 'anya_push',   dur: 0.15 },
  { anim: 'anya_climb',  dur: 0.16 },
];

async function extractSprites(srcPath) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const mask = new Uint8Array(w * h);

  // 1. Pisahkan foreground dari latar putih (#FFFFFF) & premultiply alpha
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const isWhite = r > 240 && g > 240 && b > 240;
    if (isWhite || data[i + 3] < 25) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    } else {
      mask[p] = 1;
      const a = data[i + 3] / 255;
      data[i] = Math.round(r * a);
      data[i + 1] = Math.round(g * a);
      data[i + 2] = Math.round(b * a);
    }
  }

  // 2. Deteksi bounding box tiap pose dengan flood-fill BFS
  const visited = new Uint8Array(w * h);
  const boxes = [];
  const queue = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;

      let head = 0, tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      let minX = x, maxX = x, minY = y, maxY = y;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % w;
        const cy = (cur / w) | 0;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // Cek tetangga dalam radius 4 px agar bagian terpisah tipis tetap menyatu
        for (let dy = -4; dy <= 4; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -4; dx <= 4; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const np = ny * w + nx;
            if (mask[np] && !visited[np]) {
              visited[np] = 1;
              queue[tail++] = np;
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

  // Skala metrik: tinggi berdiri idle_0 = 1.36 m (174 px)
  const scale = TARGET_STAND_PX / sprites[0].h;
  const PAD = 4;
  const SHEET_W = 1024;
  let curX = PAD, curY = PAD, rowH = 0;
  const composites = [];
  const anims = {};

  for (let i = 0; i < POSE_ORDER.length; i++) {
    const sp = sprites[i];
    const meta = POSE_ORDER[i];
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
