// Konstanta Prompt 3B: bingkai kamera, kabut rendah, genangan. TUNE = nilai belum diukur di perangkat nyata.
const TUNE = <T>(v: T): T => v;

export const POLISH_TUNE = {
  // Bingkai kamera: titik pijak Anya di fraksi tinggi layar dari ATAS (0.76 = 76% dari atas) pada semua aspek rasio.
  footScreenFrac: TUNE(0.76),
  headMargin: TUNE(0.45), // jarak aman kepala penjaga dari tepi atas layar (m)
  sentryHeadM: TUNE(1.85), // tinggi kepala penjaga dari walkwayY (m)
  maxRiseM: TUNE(1.6), // kamera boleh naik sebanyak ini demi kepala penjaga di 16:9 & 20:9 (m)
  shiftSmoothSec: TUNE(0.8),
  // Kabut rendah di pertemuan kabut terang dan tanah (di belakang bidang main, z negatif).
  mist: {
    color: "#5E819D",
    horizonColor: "#233B52",
    horizonHeightM: TUNE(0.8),
    horizonOpacity: TUNE(0.45),
    layers: [
      { z: -5, h: 1.3, op: TUNE(0.22), drift: 0.25 },
      { z: -9.5, h: 1.2, op: TUNE(0.18), drift: -0.18 },
      { z: -15, h: 1.5, op: TUNE(0.14), drift: 0.12 },
    ],
    widthM: 70,
    tileM: 16,
    texW: 256,
    texH: 128,
    fadeM: 4,
    lowLayers: 2,
    lowOpacityK: 0.85,
  },
  // Gradien tanah basah: dekat bidang main -> ke arah kamera (z = 5).
  ground: {
    playHex: TUNE("#0E1A26"),
    frontHex: TUNE("#040910"),
    glossK: TUNE(0.14),
  },
  // Gundukan: gelap & kejenuhan rendah, highlight kilau basah hanya di tepi atas.
  contour: {
    moundHex: TUNE("#1B2A3A"),
    rimK: TUNE(0.16),
    topLipHex: TUNE("#5E819D"),
    topLipOpacity: TUNE(0.22),
  },
  // Genangan: tepi tak beraturan, tengah gelap, tepi terang (tidak melebihi warna sumber).
  puddle: {
    dark: "#0A141E",
    light: "#5E819D",
    trunkK: TUNE(0.5), // kekuatan siluet batang pantulan
  },
  // Parit: kabut rendah turun ke cekungan parit dan menebal halus.
  parit: {
    mistDepthM: TUNE(0.9), // seberapa dalam kabut turun ke parit
    mistOpacityK: TUNE(1.4), // pengali opacity kabut di dalam parit
  },
  // Genangan lebar dari puddleZones (Prompt 5A).
  puddleZones: {
    sizeMin: TUNE(2.0),
    sizeMax: TUNE(6.0),
    seedOffset: TUNE(51),
    yOffset: TUNE(0.012),
  },
  // Tekstur tanah 256x256 ber-noise deterministik (Prompt 5A).
  groundTexture: {
    sizePx: TUNE(256),
    tileSizeM: TUNE(2.5),
    seed: TUNE(99),
    baseColor: TUNE("#141C22"),
    mudDark: TUNE("#0A141E"),
    mudWet: TUNE("#233B52"),
  },
};
