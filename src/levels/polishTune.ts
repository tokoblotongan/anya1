// Konstanta Prompt 3B & Tahap 2: bingkai kamera, kabut rendah/horison, tanah basah, gundukan.
const TUNE = <T>(v: T): T => v;

export const POLISH_TUNE = {
  // Bingkai kamera: kaki Anya di sekitar 74–78% tinggi layar dari atas.
  frameDropFrac: TUNE(-0.145),
  headMargin: TUNE(0.45), // jarak aman kepala penjaga dari tepi atas layar (m)
  sentryHeadM: TUNE(1.85), // tinggi kepala penjaga dari walkwayY (m)
  maxRiseM: TUNE(1.2), // kamera boleh naik sebanyak ini demi kepala penjaga (m)
  shiftSmoothSec: TUNE(0.8),
  // Kabut rendah di pertemuan kabut terang dan tanah + tepi belakang tanah (horison).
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
};
