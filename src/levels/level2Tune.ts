// Konstanta TUNE Level 2: ukuran & gerak Boku, celah ventilasi, pelat tekanan, pintu, denyut kalung, tombol isyarat, panel dev.
const TUNE = <T>(v: T): T => v;

export const DEV_PANEL = TUNE(true);

export const DEV_PANEL_TUNE = {
  topPx: TUNE(48),
  rightPx: TUNE(14),
  gapPx: TUNE(6),
  zIndex: TUNE(35),
  padY: TUNE(6),
  padX: TUNE(11),
  radiusPx: TUNE(6),
  fontPx: TUNE(12),
};

export const BOKU_TUNE = {
  lengthM: TUNE(0.55),
  heightM: TUNE(0.40),
  walkSpeed: TUNE(1.6),
  runSpeed: TUNE(3.2),
  followSpeedMult: TUNE(1.15),
  followGapM: TUNE(1.0),
  gravity: TUNE(24),
  maxFallSpeed: TUNE(18),
  groundAccel: TUNE(18),
  stopEpsM: TUNE(0.12),
  taskTriggerDistM: TUNE(1.8),
  taskBokuRangeM: TUNE(3.0),
  respawnOffsetM: TUNE(1.0),
  pulseIntervalSec: TUNE(3.0),
  pulseDurationSec: TUNE(0.65),
  pulseHaloSizeM: TUNE(0.52),
  collarLocalPos: TUNE<[number, number, number]>([0.05, 0.37, 0.24]),
  ventPassZ: TUNE(-1.25),
  normalZ: TUNE(0.25),
};

export const LV2_PUZZLE_TUNE = {
  anyaCrawlH: TUNE(0.5),
  smallGapHeightM: TUNE(0.5 - 0.08), // 0.42 m (= crawlH Anya - 0.08 m)
  doorOpenSec: TUNE(0.6),
  doorSolidThreshold: TUNE(0.9),
  doorSafePadM: TUNE(0.12),
  plateDepressY: TUNE(0.03),
  plateTouchTolY: TUNE(0.25),
  doorWidthM: TUNE(1.2),
  doorSlideH: TUNE(2.6),
  wallHeightM: TUNE(5.5),
};

export const LV2_KEYS = {
  whistleCode: "KeyV" as const,
  holdCode: "KeyB" as const,
};

export const LV2_COLORS = {
  doorBodyHex: "#1C2834",
  doorFrameHex: "#111922",
  doorClosedHex: "#B82925",
  doorOpenHex: "#3D9E90",
  ventSteelHex: "#17222D",
  ventBarsHex: "#263646",
  plateBaseHex: "#15212C",
  plateLineIdleHex: "#284452",
  plateLineActiveHex: "#4EE0C6",
  pulseHex: "#6FE3FF",
};
