// Konstanta Prompt 3B: bingkai kamera, kabut rendah, genangan. TUNE = nilai belum diukur di perangkat nyata.
const TUNE = <T>(v: T): T => v;

export const POLISH_TUNE = {
  // Bingkai kamera: kaki Anya naik di layar. Pecahan tinggi pandang (0 = perilaku lama).
  frameDropFrac: TUNE(0.085), // kaki ~65% -> ~56,5% dari atas layar
  headMargin: TUNE(0.45), // jarak aman kepala penjaga dari tepi atas layar (m)
  sentryHeadM: TUNE(1.85), // tinggi kepala penjaga dari walkwayY (m)
  maxRiseM: TUNE(1.2), // kamera boleh naik sebanyak ini demi kepala penjaga (m)
  shiftSmoothSec: TUNE(0.8),
  // Kabut rendah di pertemuan kabut terang dan tanah (di belakang bidang main, z negatif).
  mist: {
    color: "#5E819D",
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
  // Genangan: tepi tak beraturan, tengah gelap, tepi terang (tidak melebihi warna sumber).
  puddle: {
    dark: "#0A141E",
    light: "#5E819D",
    trunkK: TUNE(0.5), // kekuatan siluet batang pantulan
  },
};
