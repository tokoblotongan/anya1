// Konstanta TUNE Prompt 2: cahaya, bayangan, dan fokus warna. Semua nilai belum diukur di perangkat nyata.
const TUNE = <T>(v: T): T => v;

export const LIGHT_TUNE = {
  /** "auto": high bila pointer: fine, low untuk layar sentuh. "off": tanpa peta bayangan dan tanpa blob. */
  shadowTier: TUNE<"auto" | "off" | "high" | "low">("auto"),
  shadowMapSize: TUNE(1024),
  shadowHalfW: TUNE(10), // kamera bayangan ortografik: ±10 m horizontal
  shadowHalfH: TUNE(6), // ±6 m vertikal: prop di z=-3 menambah offset ±1,8 m karena cahaya miring
  shadowNear: TUNE(4),
  shadowFar: TUNE(34),
  shadowBias: TUNE(-0.0004),
  shadowNormalBias: TUNE(0.03),
  moonOffset: TUNE<[number, number, number]>([-6, 12, 10]), // depan-atas-kiri dari pemain
  moonIntensity: TUNE(0.95),
  hemiIntensity: TUNE(0.9),
  /** Jumlah SpotLight nyata yang dibagi ke semua sorot/senter (tetap, tanpa rekompilasi shader). */
  maxSpotLights: TUNE(3),
  blobOpacity: TUNE(0.5),
  blobOpacityHigh: TUNE(0.3), // lebih tipis di HIGH karena sudah ada bayangan nyata
  anyaBlob: TUNE<[number, number]>([0.9, 0.5]),
  dogBlob: TUNE<[number, number]>([0.6, 0.3]),
  sentryBlob: TUNE<[number, number]>([0.8, 0.5]),
  jumpFadeM: TUNE(1.5), // tinggi lompat tempat blob Anya hilang
  jumpShrink: TUNE(0.45), // seberapa banyak blob mengecil di puncak lompat
  aoOpacity: TUNE(0.55),
  underTruckOpacity: TUNE(0.7),
  actorFogK: TUNE(0.35), // 1 = kabut penuh, 0 = tanpa kabut
  actorRimBoost: TUNE(1.35),
  toonSteps: TUNE<number[]>([58, 118, 188, 255]), // gradien toon 4 langkah
};

export const LIGHT_COLORS = {
  beamCyan: "#7FD6DC", // berkas sorot menara (palet JSON tidak diubah)
  tailRed: "#E8382E", // halo lampu belakang truk
  jacketGlow: "#3D120E", // emissive hangat tipis di jaket Anya
  warehouseNeon: "#7FD6F5",
  bunkerNeon: "#7FE6FF",
  cageLamp: "#BDEBFF",
} as const;
