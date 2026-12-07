// Pusat konstanta TUNE (nilai yang belum diukur di perangkat nyata).
// Hitbox pemain SELALU dari sini + LevelData.player, tidak pernah dari mesh/tulang anya.glb.
import type { FrameKind } from "./LevelSchema";

/** Penanda nilai yang masih perlu di-tune saat playtest. */
const TUNE = <T>(v: T): T => v;

export const PLAYER_TUNE = {
  width: TUNE(0.44),
  walkSpeed: TUNE(2.4),
  runSpeed: TUNE(4.6),
  crouchSpeed: TUNE(1.3),
  crawlSpeed: TUNE(1.1),
  pushSpeed: TUNE(1.15),
  groundAccel: TUNE(22),
  airAccel: TUNE(9),
  gravity: TUNE(24),
  jumpVelocity: TUNE(8.0), // tinggi lompat ≈ v²/2g ≈ 1.33 m
  coyoteSec: TUNE(0.1),
  jumpBufferSec: TUNE(0.12),
  maxFallSpeed: TUNE(18),
  ledgeReachAboveHead: TUNE(0.18), // seberapa tinggi tangan bisa meraih tepi
  climbSec: TUNE(0.55),
  interactRange: TUNE(1.3),
  rescueSec: TUNE(1.2),
  unlockSec: TUNE(1.0),
};

export const CRATE_TUNE = {
  massFactor: TUNE(1.0), // pengali kecepatan dorong (1 = pushSpeed)
};

export const DOG_TUNE = {
  followGap: TUNE(1.0),
  maxSpeed: TUNE(5.2),
  teleportIfFarM: TUNE(7),
};

export const DETECT_TUNE = {
  litDecayRate: TUNE(2.0), // pengurangan meter "terlihat" per detik saat aman
  sentryEyeHeight: TUNE(1.6),
  sentryAlertWaitSec: TUNE(1.2),
  gateOpenSec: TUNE(1.3),
  gateCloseSec: TUNE(0.45),
};

export const CAMERA_TUNE = {
  distance: TUNE(20),
  heightAbovePlayer: TUNE(2.1),
  lookAtAbovePlayer: TUNE(1.1),
  followLerp: TUNE(3.2),
  maxViewHeightM: TUNE(10.5), // batas tinggi pandang di layar portrait
};

export const RENDER_TUNE = {
  maxPixelRatio: TUNE(1.75),
  rainDrops: TUNE(1500),
  rainSpeed: TUNE(17),
  rainSlant: TUNE(0.22),
  shadowMap: false,
  groundDepthM: TUNE(140), // lantai membentang ke belakang; kabut menelan batas horison
  groundWetGloss: TUNE(0.14), // kilau basah lemah di permukaan tanah
};

/** L0: bingkai depan. u = koordinat layar (-1 kiri, 0 tengah, +1 kanan). */
export const FRAME_TUNE = {
  blendM: TUNE(6), // lebar campuran antar segmen di sekitar x pemain (m)
  fadeMin: TUNE(0.18), // alpha minimum di tengah layar / di depan Anya
  edgeFrom: TUNE(0.70), // |u| mulai pulih agar siluet fokus di tepi ±12–15% layar
  edgeTo: TUNE(0.86), // |u| tempat siluet penuh di tepi layar
  anyaClearU: TUNE(0.12), // jarak layar dari Anya yang masih memakai fadeMin
  anyaFullU: TUNE(0.42), // jarak layar dari Anya yang sudah alpha penuh
  trunkWidthRange: TUNE<[number, number]>([0.14, 0.24]), // lebar batang L0 lebih ramping
  forestBushes: TUNE(1), // jumlah semak hitam per batang hutan L0 dikurangi
  zNear: TUNE(4), // cadangan bila JSON tak punya layer fg_silhouette
  zSpan: TUNE(1.8), // variasi kedalaman potongan bingkai (L0 = zNear … zNear+zSpan)
  tintFog: TUNE(0.08), // campuran siluet ke warna kabut (biru tipis)
  cornerU: TUNE(0.95), // posisi layar semak sudut
  cornerScale: TUNE<[number, number]>([0.9, 0.85]),
  spacingM: TUNE<Record<FrameKind, [number, number]>>({
    forest: [14, 20],
    pipes: [12, 17],
    industrial: [12, 17],
    bunker: [12, 17],
  }),
};

/** Papan tanda anjing (poster_post): terang & berkontras di kabut tanpa PointLight baru. */
export const POSTER_TUNE = {
  tintHex: TUNE("#CBEAF8"),
  emissiveHex: TUNE("#2B4A60"),
  widthM: TUNE(0.42),
  heightM: TUNE(0.52),
  posY: TUNE(1.78),
  posZ: TUNE(-0.42),
  haloHex: TUNE("rgba(203,234,248,0.28)"),
  haloSize: TUNE<[number, number]>([1.05, 1.15]),
};

/** L1/L3/L5 + kabut antar lapisan. */
export const DEPTH_TUNE = {
  grassMinH: TUNE(0.18),
  grassMaxH: TUNE(0.45), // ilalang depan-main ≤ 0,5 m
  grassSpacing: TUNE(0.75),
  grassNearAlpha: TUNE(0.2), // alpha ilalang tepat di depan Anya
  grassClearM: TUNE(0.9),
  grassFullM: TUNE(2.4),
  fogMixL1: TUNE(0.1),
  fogMixL3: TUNE(0.2),
  fogMixL5: TUNE(0.4),
  mistZ: TUNE([-0.9, -2.4, -6, -12, -22, -34]), // sheet kabut di antara lapisan
};

type ForestLayerTune = {
  p: number; hex: string; trunks: number; widthM: [number, number];
  branches: number; grass: number; seed: number; blur: number; fogMix: number;
};

/** Hutan 5 lapis: batang ramping 0,3–0,8 m (lebar DUNIA), makin jauh makin pucat dan buram. */
export const FOREST_TUNE = {
  tiltChance: TUNE(0.25), // peluang batang miring kuat
  layers: TUNE<ForestLayerTune[]>([
    { p: 0.85, hex: "#08121C", trunks: 15, widthM: [0.45, 0.8], branches: 3, grass: 22, seed: 3, blur: 1, fogMix: 0 },
    { p: 0.7, hex: "#0D1B28", trunks: 20, widthM: [0.4, 0.75], branches: 3, grass: 26, seed: 7, blur: 1, fogMix: 0.08 },
    { p: 0.55, hex: "#14263A", trunks: 26, widthM: [0.35, 0.7], branches: 2, grass: 18, seed: 11, blur: 1.4, fogMix: 0.2 },
    { p: 0.42, hex: "#1E3448", trunks: 34, widthM: [0.3, 0.6], branches: 2, grass: 8, seed: 19, blur: 2, fogMix: 0.34 },
    { p: 0.32, hex: "#2A4358", trunks: 44, widthM: [0.3, 0.55], branches: 1, grass: 0, seed: 23, blur: 2.6, fogMix: 0.5 },
  ]),
};

/** Pagar perimeter musuh, penjaga jauh di kabut, dan kawanan 3 serigala pemburu (s2 -> s4). */
export const FENCE_PATROL_TUNE = {
  wireThicknessPx: TUNE(4.2),
  postRadiusM: TUNE(0.085),
  braceRadiusM: TUNE(0.05),
  frontSidePostZ: TUNE(2.35),
  backFenceZ: TUNE(-7.0),
  backFenceLengthM: TUNE(42.0), // membentang dari x=22 sampai x=64 (berhenti sebelum area sorot s3)
  patrolZ: TUNE(-12.2), // penjaga mundur lebih jauh ke kabut (z ≈ -12.2)
  guards: TUNE([
    { xMin: 26.5, xMax: 34.5, speed: 0.8, sweepCenterDeg: -165, sweepAmpDeg: 28, phase: 0.2 },
    { xMin: 38.5, xMax: 47.0, speed: 0.75, sweepCenterDeg: -175, sweepAmpDeg: 32, phase: 2.1 },
    { xMin: 51.0, xMax: 60.5, speed: 0.9, sweepCenterDeg: 170, sweepAmpDeg: 26, phase: 4.0 },
  ]),
  beamLengthM: TUNE(13.2), // menjorok jauh menyapu wilayah dekat jalur main Anya (z ≈ -1.5..+1.0)
  beamRadiusM: TUNE(1.55),
  beamStrength: TUNE(0.3),
  pack: TUNE({
    count: 3,
    distantHomeX: 55.5,
    distantZ: -11.8,
    fenceStopZ: -7.36, // tertahan tepat di balik pagar kawat belakang (z = -7.0)
    fenceEndX: 64.0,
    fenceFadeOutEndX: 66.5, // batas fade-out suara di pagar saat Anya menjauh menuju lampu sorot
    ditchTriggerX: 43.5, // pemicu saat Anya melompati parit (41..43.2) dan mendarat di x > 43.5
    chargeSpeed: 6.4, // lari cepat dari kejauhan menuju pagar saat mendengar lompatan parit
    distantBarkIntervalSec: 3.8,
    distantBarkVol: 0.06,
    distantBarkMuffleHz: 620,
    fenceBarkIntervalSec: 1.35,
    fenceBarkVol: 0.3,
    fenceBarkMuffleHz: 1850,
    warehouseTriggerX: 103.5, // setelah lolos sorot s3 & masuk area gudang (pagar sudah tak ada)
    warehouseEntryX: 98.5,
    warehouseChaseSpeed: 5.5,
    crateOrbitRadiusM: 1.55,
    annexRoofX: 115.5,
    annexRoofY: 2.6,
    annexWallX: 115.2,
  }),
  audio: TUNE({
    farUrl: "/assets/aistudio/anjing_masih_jauh_f6017f45.mp3",
    fenceUrl: "/assets/aistudio/anjing_dipagar_1ccc6558.mp3",
    chaseUrl: "/assets/aistudio/anjing_mendekat_0685e05a.mp3",
    farBaseVol: 0.28,
    fenceBaseVol: 0.82,
    chaseBaseVol: 0.88,
    fadeSec: 0.45,
    pulseIntervalSec: 1.45,
  }),
};

/** Palet biru malam X-Files (fallback; sumber utama = LevelData.look.palette). */
export const XFILES_PALETTE = {
  fgSilhouetteHex: "#040910",
  playGroundHex: "#0E1A26",
  bgFogTopHex: "#233B52",
  bgFogHorizonHex: "#5E819D",
  keyLightColdHex: "#CBEAF8",
  rimLightBlueHex: "#7FB4E0",
  playerAccentHex: "#8C3632",
  hazardAccentHex: "#B82925",
} as const;

/** Warna properti tambahan yang tidak ada di palet utama. */
export const PROP_COLORS = {
  skin: "#D9B39A",
  hair: "#2A1D17",
  pants: "#151A22",
  boots: "#8A96A0",
  dogWhite: "#E8EEF2",
  dogPatch: "#3B2A20",
  wood: "#2B2A26",
  metal: "#24323F",
  concrete: "#1A2836",
  mud: "#141C22",
  paper: "#C9D2D6",
  fluorescent: "#9FE8FF",
  alarmBlue: "#3AA0FF",
} as const;

export const ANYA_SPRITE_TUNE = {
  ANYA_PPM: TUNE(128),
  ANYA_LIFT: TUNE(3.25),
  ANYA_RIM: TUNE(0.25),
  ANYA_INK: TUNE(0.85),
  rimHex: TUNE("#5E88B5"),
};

export const WOLF_SPRITE_TUNE = {
  WOLF_PPM: TUNE(128),
  WOLF_HEIGHT_M: TUNE(0.78),
  WOLF_LIFT: TUNE(3.45),
  WOLF_RIM: TUNE(0.32),
  WOLF_INK: TUNE(0.85),
  rimHex: TUNE("#5E88B5"),
};

export { SENTRY_SPRITE_TUNE } from "./guardTune";
export { LIGHT_TUNE, LIGHT_COLORS } from "./lightTune";
export { TERRAIN_TUNE } from "./terrainTune";
