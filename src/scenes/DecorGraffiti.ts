// Pembuat atlas CanvasTexture cat semprot & noda air tanpa teks + InstancedMesh decal dinding belakang.
import * as THREE from "three";
import {
  DECOR_COLORS as C, DECOR_GRAFFITI_TUNE as G, DECOR_LAYOUT_TUNE as L, DECOR_LIGHT_TUNE as LT,
} from "../levels/decorTune";
import { type DecorPlacement, mulberry32 } from "./DecorLayout";

const SYMBOLS = [
  "spiral_echo", "dog_stencil", "eye_open", "eye_crossed",
  "arrow_right", "tally", "handprints", "bolt",
  "scribble_loops", "x_mark", "hint_plate", "hint_carry",
  "hint_scanner", "stain_streak",
] as const;

export type GraffitiSymbol = (typeof SYMBOLS)[number];

const INDEX = new Map<string, number>(SYMBOLS.map((s, i) => [s, i]));

function sprayStroke(ctx: CanvasRenderingContext2D, rng: () => number, x0: number, y0: number, x1: number, y1: number, r: number, color: string): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(6, Math.ceil(dist / Math.max(1.5, r * 0.45)));
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    for (let k = 0; k < 5; k++) {
      const a = rng() * Math.PI * 2;
      const rad = Math.pow(rng(), 0.65) * r;
      ctx.globalAlpha = 0.22 + (1 - rad / r) * 0.55;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 0.9 + rng() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (rng() < 0.45 && dist > 18) {
    const dx = x0 + (x1 - x0) * (0.25 + rng() * 0.5);
    const dy = y0 + (y1 - y0) * (0.25 + rng() * 0.5);
    const dLen = r * (1.8 + rng() * 3.2);
    ctx.globalAlpha = 0.32;
    ctx.fillRect(dx - 0.8, dy, 1.6, dLen);
    ctx.beginPath();
    ctx.arc(dx, dy + dLen, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function sprayArc(ctx: CanvasRenderingContext2D, rng: () => number, cx: number, cy: number, rad: number, a0: number, a1: number, sr: number, col: string): void {
  const segs = Math.max(10, Math.ceil(Math.abs(a1 - a0) * rad / 5));
  let px = cx + Math.cos(a0) * rad;
  let py = cy + Math.sin(a0) * rad;
  for (let i = 1; i <= segs; i++) {
    const a = a0 + ((a1 - a0) * i) / segs;
    const nx = cx + Math.cos(a) * rad;
    const ny = cy + Math.sin(a) * rad;
    sprayStroke(ctx, rng, px, py, nx, ny, sr, col);
    px = nx;
    py = ny;
  }
}

function drawSymbol(ctx: CanvasRenderingContext2D, sym: GraffitiSymbol, size: number, seed: number): void {
  const rng = mulberry32(seed);
  const m = size * 0.16;
  const w = size - m * 2;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const pale = C.paintPaleHex;
  const cyan = C.cyanDimHex;
  const sr = Math.max(2.2, size * 0.016);

  if (sym === "stain_streak") {
    for (let i = 0; i < 14; i++) {
      const x = m + rng() * w;
      const y0 = m * 0.4 + rng() * w * 0.25;
      const y1 = size - m * 0.4 - rng() * w * 0.2;
      const grad = ctx.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, "rgba(4,9,16,0.75)");
      grad.addColorStop(0.7, "rgba(14,26,38,0.45)");
      grad.addColorStop(1, "rgba(4,9,16,0)");
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x, y0, 3 + rng() * 7, y1 - y0);
    }
    ctx.globalAlpha = 1;
    return;
  }

  for (let i = 0; i < G.oversprayCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.5) * w * 0.48;
    ctx.fillStyle = rng() < 0.7 ? pale : cyan;
    ctx.globalAlpha = 0.04 + rng() * 0.08;
    ctx.fillRect(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 1.5, 1.5);
  }

  switch (sym) {
    case "spiral_echo":
      for (let k = 0; k < 3; k++) sprayArc(ctx, rng, cx - w * 0.06, cy, w * (0.14 + k * 0.11), -1.15, 1.15, sr, k === 1 ? cyan : pale);
      sprayStroke(ctx, rng, cx - w * 0.16, cy - w * 0.06, cx - w * 0.16, cy + w * 0.06, sr, pale);
      break;
    case "dog_stencil":
      sprayStroke(ctx, rng, m + w * 0.2, cy + w * 0.06, m + w * 0.62, cy + w * 0.04, sr * 1.4, pale);
      sprayStroke(ctx, rng, m + w * 0.62, cy + w * 0.02, m + w * 0.76, cy - w * 0.14, sr * 1.2, pale);
      sprayStroke(ctx, rng, m + w * 0.76, cy - w * 0.14, m + w * 0.86, cy - w * 0.1, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.72, cy - w * 0.16, m + w * 0.69, cy - w * 0.28, sr * 0.9, cyan);
      sprayStroke(ctx, rng, m + w * 0.26, cy + w * 0.08, m + w * 0.24, cy + w * 0.28, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.56, cy + w * 0.06, m + w * 0.58, cy + w * 0.28, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.2, cy + w * 0.04, m + w * 0.11, cy - w * 0.1, sr * 0.9, pale);
      break;
    case "eye_open":
      sprayArc(ctx, rng, cx, cy + w * 0.18, w * 0.36, -2.35, -0.79, sr, pale);
      sprayArc(ctx, rng, cx, cy - w * 0.18, w * 0.36, 0.79, 2.35, sr, pale);
      sprayArc(ctx, rng, cx, cy, w * 0.1, 0, Math.PI * 2, sr, cyan);
      break;
    case "eye_crossed":
      drawSymbol(ctx, "eye_open", size, seed + 17);
      sprayStroke(ctx, rng, m + w * 0.12, m + w * 0.16, size - m - w * 0.12, size - m - w * 0.16, sr * 1.1, cyan);
      break;
    case "arrow_right":
      sprayStroke(ctx, rng, m + w * 0.1, cy, m + w * 0.32, cy, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.42, cy, m + w * 0.84, cy, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.64, cy - w * 0.18, m + w * 0.86, cy, sr, pale);
      sprayStroke(ctx, rng, m + w * 0.64, cy + w * 0.18, m + w * 0.86, cy, sr, pale);
      break;
    case "tally":
      for (let i = 0; i < 4; i++) {
        const x = m + w * (0.22 + i * 0.14);
        sprayStroke(ctx, rng, x, m + w * 0.2, x + (rng() - 0.5) * 4, size - m - w * 0.2, sr, pale);
      }
      sprayStroke(ctx, rng, m + w * 0.16, size - m - w * 0.28, m + w * 0.76, m + w * 0.26, sr, cyan);
      break;
    case "handprints":
      for (let h = 0; h < 3; h++) {
        const hx = m + w * (0.24 + h * 0.26);
        const hy = cy + (h === 1 ? -w * 0.12 : w * 0.08);
        sprayArc(ctx, rng, hx, hy, w * 0.07, 0, Math.PI * 2, sr * 1.1, pale);
        for (let f = -1; f <= 1; f++) sprayStroke(ctx, rng, hx + f * w * 0.04, hy - w * 0.05, hx + f * w * 0.05, hy - w * 0.16, sr * 0.7, pale);
      }
      break;
    case "bolt":
      sprayStroke(ctx, rng, cx + w * 0.08, m + w * 0.12, cx - w * 0.12, cy + w * 0.02, sr, cyan);
      sprayStroke(ctx, rng, cx - w * 0.12, cy + w * 0.02, cx + w * 0.1, cy + w * 0.02, sr, cyan);
      sprayStroke(ctx, rng, cx + w * 0.1, cy + w * 0.02, cx - w * 0.08, size - m - w * 0.12, sr, cyan);
      break;
    case "scribble_loops":
      for (let k = 0; k < 4; k++) {
        const lx = m + w * (0.22 + k * 0.18);
        sprayArc(ctx, rng, lx, cy, w * (0.11 + (k % 2) * 0.05), 0.2, Math.PI * 1.85, sr * 0.85, k % 2 === 0 ? pale : cyan);
      }
      break;
    case "x_mark":
      sprayStroke(ctx, rng, m + w * 0.18, m + w * 0.18, size - m - w * 0.18, size - m - w * 0.18, sr * 1.15, pale);
      sprayStroke(ctx, rng, size - m - w * 0.18, m + w * 0.18, m + w * 0.18, size - m - w * 0.18, sr * 1.15, pale);
      break;
    case "hint_plate": {
      const p0 = m + w * 0.2, p1 = size - m - w * 0.2, py0 = m + w * 0.12, py1 = cy + w * 0.08;
      sprayStroke(ctx, rng, p0, py0, p1, py0, sr, pale);
      sprayStroke(ctx, rng, p1, py0, p1, py1, sr, pale);
      sprayStroke(ctx, rng, p1, py1, p0, py1, sr, pale);
      sprayStroke(ctx, rng, p0, py1, p0, py0, sr, pale);
      sprayArc(ctx, rng, cx, (py0 + py1) * 0.5 + w * 0.03, w * 0.06, 0, Math.PI * 2, sr, cyan);
      for (let t = -1; t <= 1; t++) sprayArc(ctx, rng, cx + t * w * 0.06, (py0 + py1) * 0.5 - w * 0.06, w * 0.025, 0, Math.PI * 2, sr * 0.8, cyan);
      sprayStroke(ctx, rng, cx, py1 + w * 0.08, cx, size - m - w * 0.1, sr, pale);
      sprayStroke(ctx, rng, cx - w * 0.1, size - m - w * 0.2, cx, size - m - w * 0.1, sr, pale);
      sprayStroke(ctx, rng, cx + w * 0.1, size - m - w * 0.2, cx, size - m - w * 0.1, sr, pale);
      break;
    }
    case "hint_carry":
      sprayArc(ctx, rng, cx - w * 0.12, m + w * 0.22, w * 0.07, 0, Math.PI * 2, sr, pale);
      sprayStroke(ctx, rng, cx - w * 0.12, m + w * 0.3, cx - w * 0.12, size - m - w * 0.14, sr * 1.1, pale);
      sprayStroke(ctx, rng, cx - w * 0.12, cy - w * 0.04, cx + w * 0.14, cy - w * 0.08, sr, pale);
      sprayStroke(ctx, rng, cx + w * 0.02, cy - w * 0.16, cx + w * 0.24, cy - w * 0.22, sr * 1.1, cyan);
      sprayArc(ctx, rng, cx + w * 0.26, cy - w * 0.26, w * 0.045, 0, Math.PI * 2, sr * 0.9, cyan);
      break;
    case "hint_scanner":
      sprayArc(ctx, rng, cx - w * 0.12, cy + w * 0.12, w * 0.24, -2.3, -0.85, sr, pale);
      sprayArc(ctx, rng, cx - w * 0.12, cy - w * 0.12, w * 0.24, 0.85, 2.3, sr, pale);
      sprayArc(ctx, rng, cx - w * 0.12, cy, w * 0.06, 0, Math.PI * 2, sr, cyan);
      for (let i = 0; i < 3; i++) {
        const lx = cx + w * (0.16 + i * 0.09);
        sprayStroke(ctx, rng, lx, m + w * 0.2, lx, size - m - w * 0.2, sr * 0.9, cyan);
      }
      break;
  }
  ctx.globalAlpha = 1;
}

export function buildGraffitiAtlas(seed: number): THREE.CanvasTexture {
  const S = G.atlasSizePx;
  const cell = S / G.cols;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, S, S);
  SYMBOLS.forEach((sym, i) => {
    const col = i % G.cols;
    const row = Math.floor(i / G.cols);
    ctx.save();
    ctx.translate(col * cell, row * cell);
    drawSymbol(ctx, sym, cell, (seed + i * 977) >>> 0);
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

export function buildDecalMesh(placements: readonly DecorPlacement[], atlas: THREE.CanvasTexture): THREE.InstancedMesh | null {
  const items = placements.filter((p) => p.kind === "graffiti" || p.kind === "stain");
  if (items.length === 0) return null;

  const geo = new THREE.PlaneGeometry(1, 1);
  const uvOffset = new Float32Array(items.length * 2);
  const alphaArr = new Float32Array(items.length);
  const du = 1 / G.cols;
  const dv = 1 / G.rows;

  const mat = new THREE.MeshToonMaterial({
    map: atlas,
    color: "#FFFFFF",
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aUvOff;\nattribute float aAlpha;\nvarying vec2 vAtlasUv;\nvarying float vDecalAlpha;")
      .replace("#include <uv_vertex>", `#include <uv_vertex>\nvAtlasUv = vec2(uv.x * ${du.toFixed(4)} + aUvOff.x, (1.0 - uv.y) * ${dv.toFixed(4)} + aUvOff.y);\nvDecalAlpha = aAlpha;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vAtlasUv;\nvarying float vDecalAlpha;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor = texture2D(map, vAtlasUv);\ndiffuseColor.a *= vDecalAlpha;");
  };
  mat.customProgramCacheKey = () => "lv2_decor_decal_v1";

  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  items.forEach((it, i) => {
    const sym = it.kind === "stain" ? "stain_streak" : it.variant;
    const idx = INDEX.get(sym) ?? 0;
    uvOffset[i * 2] = (idx % G.cols) * du;
    uvOffset[i * 2 + 1] = Math.floor(idx / G.cols) * dv;
    const baseOp = it.kind === "stain"
      ? LT.stainOpacity
      : LT.graffitiOpacityMin + it.phase * (LT.graffitiOpacityMax - LT.graffitiOpacityMin);
    alphaArr[i] = Math.min(1, baseOp * it.dim);
    pos.set(it.x, it.y, it.kind === "stain" ? L.decalZ : it.z);
    quat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), it.r);
    scl.set(it.w, it.h, 1);
    mesh.setMatrixAt(i, m.compose(pos, quat, scl));
  });

  geo.setAttribute("aUvOff", new THREE.InstancedBufferAttribute(uvOffset, 2));
  geo.setAttribute("aAlpha", new THREE.InstancedBufferAttribute(alphaArr, 1));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
