// Konstanta TUNE Prompt 3: hujan, pantulan genangan, dinding lumpur, film, kamera. Semua belum diukur di perangkat nyata.
const TUNE = <T>(v: T): T => v;

export type RainLayerSpec = {
  z: number; // kedalaman plane (kamera di z=20)
  tile: number; // ukuran satu ulangan tekstur (m)
  opacity: number;
  fall: number; // laju jatuh (m/dtk)
  widthPx: number; // tebal goresan pada tekstur 512 px
  count: number; // jumlah goresan per tile
  lenPx: [number, number];
  follow: number; // 0..1 seberapa kuat pola mengikuti dunia (paralaks)
  color: string;
};

export const RAIN_TUNE = {
  slantDeg: TUNE(12),
  defaultDensity: TUNE(0.8), // dipakai bila segmen tak punya look.rainDensity
  smoothSec: TUNE(1.6), // konstanta waktu perpindahan kepadatan antar segmen
  crossfadeM: TUNE(5), // lebar zona peralihan di batas segmen
  texHigh: TUNE(512),
  texLow: TUNE(256),
  lowLayers: TUNE(2), // tier low: hanya layer terdekat dan terjauh
  lowOpacityK: TUNE(0.85),
  renderOrder: TUNE(20), // digambar setelah kabut dan sinar kabut, tambahan aditif, jadi tidak tertutup
  layers: TUNE<RainLayerSpec[]>([
    { z: 3.4, tile: 6.5, opacity: 0.2, fall: 15, widthPx: 1.5, count: 22, lenPx: [110, 190], follow: 0.8, color: "#C6DDEB" },
    { z: -4.5, tile: 5.5, opacity: 0.17, fall: 12, widthPx: 1.1, count: 34, lenPx: [80, 150], follow: 0.5, color: "#A9C6D9" },
    { z: -15, tile: 8, opacity: 0.11, fall: 9, widthPx: 0.8, count: 52, lenPx: [60, 110], follow: 0.25, color: "#8EAEC4" },
  ]),
};

export const REFLECT_TUNE = {
  streakWidth: TUNE(0.42),
  streakLen: TUNE(3.2), // panjang goresan ke arah kamera (m); 1 m z kira-kira 0,19 m di layar
  frontZ: TUNE(4.6), // goresan tidak melewati tepi depan lantai (z=5)
  tailK: TUNE(0.85),
  neonK: TUNE(0.6),
  lampK: TUNE(0.5),
  searchK: TUNE(0.75),
  searchWidth: TUNE(0.6),
  searchLen: TUNE(2.8),
  puddleOpacity: TUNE(0.6),
  puddleSize: TUNE<[number, number]>([2.1, 1.4]),
  rippleMax: TUNE(10),
  rippleMaxLow: TUNE(4),
  rippleEverySec: TUNE<[number, number]>([0.35, 1.2]),
  rippleLifeSec: TUNE(1.3),
  rippleDiameter: TUNE(0.9),
  rippleK: TUNE(0.55),
  rippleColor: TUNE("#BCD8EA"),
  viewRangeM: TUNE(14), // riak hanya muncul di genangan sedekat ini dari kamera
};

export const MUD_TUNE = {
  layerH: TUNE<[number, number]>([0.35, 0.65]),
  protrude: TUNE<[number, number]>([0.02, 0.14]),
  jitter: TUNE(0.03),
  segM: TUNE(1.3),
  zFront: TUNE(3.6),
  zBack: TUNE(-14),
  zFeatherM: TUNE(1.4), // jarak pudar alpha menuju zFront agar tidak memotong tajam di tepi depan
  yFeatherM: TUNE(0.45), // jarak pudar alpha menuju dasar dinding yBot
  lipW: TUNE(0.08),
  lipOpacity: TUNE(0.42),
  lipColor: TUNE("#6C93AA"),
  rim: TUNE(0.24),
  tones: TUNE(["#151D24", "#1D1B1A", "#10191F"]),
  seed: TUNE(31),
};

export const FILM_TUNE = {
  grainTilePx: TUNE(224),
  grainAmp: TUNE(0.056), // ~35% dari 0.16 agar butiran halus di langit & siluet pohon
  grainAlpha: TUNE(0.24),
  grainLowScale: TUNE(0.45), // pengurang tambahan saat lowTier() aktif
  grainSteps: TUNE(8),
  grainFps: TUNE(10),
  vignetteInner: TUNE(0.5),
  vignetteStrength: TUNE(0.34),
  legacyVignetteK: TUNE(0.5), // #vignette lama di index.html diredam agar tidak menumpuk
};

export const FEEL_TUNE = {
  lookSmoothSec: TUNE(0.9), // easing lookAhead (smooth damp)
  idleLookK: TUNE(0.35), // sisa lookAhead saat diam
  breathAmpX: TUNE(0.02), // meter, batas total napas 0,05
  breathAmpY: TUNE(0.03),
  breathPeriodSec: TUNE<[number, number]>([11, 7]),
};

export const DRIP_TUNE = {
  maxDrips: TUNE(24),
  maxDripsLow: TUNE(8),
  fallSpeed: TUNE(6.5),
  spawnRadius: TUNE(3.0), // meter dari kamera
  dripColor: TUNE("#CBEAF8"),
  length: TUNE(0.15),
  opacity: TUNE(0.4),
};
