// Konstanta tuning untuk pagar perimeter luar dan penjaga sprite 2D/2.5D (7A-1 + Sentry Sprite).
const TUNE = <T>(v: T): T => v;
const BASE = (import.meta.env?.BASE_URL ?? "/").replace(/\/?$/, "/");

export type GuardAnimKey = "walk" | "idle" | "alert";

export type GuardSheetCfg = {
  path: string;
  frames: number;
  scaleMult: number;
};

export type GuardSpawnCfg = {
  xMin: number;
  xMax: number;
  z: number;
  phase: number;
  tintIdx: number;
  scaleJitter: number;
  idlePauseMinSec: number;
  idlePauseMaxSec: number;
};

export const SENTRY_SPRITE_TUNE = {
  standHeightM: TUNE(1.78), // tinggi penjaga dewasa proporsional terhadap Anya 1.36 m
  idleFps: TUNE(4.5), // kecepatan frame saat berjaga diam di ujung patroli
  walkFps: TUNE(9.0), // kecepatan frame saat berjalan patroli
  alertFps: TUNE(10.0), // kecepatan frame saat curiga / menyorot ke depan
  alertLitThreshold: TUNE(0.15), // ambang meter ketahuan (lit) untuk animasi alert
  chromaThreshold: TUNE(0.25), // ambang g - max(r, b) untuk chroma key hijau #00FF00
  chromaSoftLow: TUNE(0.12), // batas bawah alpha lembut anti-gerigi tepi
  chromaDespill: TUNE(0.04), // batas pembersihan green spill pada tepi topi/mantel/wajah
  rimStrength: TUNE(0.28), // kekuatan rim light #7FB4E0 di tepi siluet
  nightShade: TUNE(0.76), // penggelapan ringan agar menyatu dengan malam (tidak seperti stiker terang)
  fogK: TUNE(0.42), // bauran kabut malam penjaga catwalk
  perimeterFogK: TUNE(0.66), // bauran kabut lebih tebal untuk penjaga jauh di z=-12.2
  torchGlow: TUNE(0.26), // pendar redup lensa senter di sprite (tanpa lampu baru)
  alphaTest: TUNE(0.04),
  torchOffsets: TUNE<Record<GuardAnimKey, { dx: number; y: number; z: number }>>({
    idle: { dx: 0.24, y: 0.80, z: 0.14 },
    walk: { dx: 0.31, y: 0.83, z: 0.14 },
    alert: { dx: 0.36, y: 0.86, z: 0.14 },
  }),
};

export const GUARD_TUNE = {
  sheets: TUNE<Record<GuardAnimKey, GuardSheetCfg>>({
    walk: { path: `${BASE}assets/aistudio/guard_walk_8f_green_v1_90497014.png`, frames: 8, scaleMult: 1.0 },
    idle: { path: `${BASE}assets/aistudio/guard_idle_6f_green_v1_71ad8e03.png`, frames: 6, scaleMult: 1.0 },
    alert: { path: `${BASE}assets/aistudio/guard_alert_6f_green_v1_72730787.png`, frames: 7, scaleMult: 1.0 },
  }),
  guardHeightM: TUNE(1.85),
  atlasTargetPx: TUNE(260),
  atlasPadPx: TUNE(4),
  inkWidth: TUNE(0.6),
  rimStrength: TUNE(0.2),
  fogK: TUNE(0.6),
  shadowLift: TUNE(3.1),
  tints: TUNE(["#FFFFFF", "#E6F0F8", "#D6E3ED"] as const),
  strideM: TUNE(1.3),
  walkSpeed: TUNE(0.9),
  idleFrameDur: TUNE(0.28),
  scaleJitterMax: TUNE(0.03),
  fence: TUNE({
    x0: 20,
    x1: 78,
    z: -3.0,
    heightM: 2.55,
    postSpacingM: 3.5,
    postW: 0.18,
    postD: 0.24,
    wireThickMult: 2.5,
  }),
  guards: TUNE<GuardSpawnCfg[]>([
    { xMin: 40, xMax: 52, z: -6.8, phase: 0.18, tintIdx: 0, scaleJitter: -0.024, idlePauseMinSec: 2.0, idlePauseMaxSec: 4.0 },
    { xMin: 51, xMax: 63, z: -9.0, phase: 2.25, tintIdx: 1, scaleJitter: 0.008, idlePauseMinSec: 2.0, idlePauseMaxSec: 4.0 },
    { xMin: 62, xMax: 75, z: -11.2, phase: 4.12, tintIdx: 2, scaleJitter: 0.027, idlePauseMinSec: 2.0, idlePauseMaxSec: 4.0 },
  ]),
};
