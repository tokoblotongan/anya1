// Konstanta TUNE Level 2: Boku, peluk, denyut kalung, pemindai resonansi, pelat, pintu, prop visual, panel dev.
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
  hugRangeM: TUNE(1.2),
  hugOffsetX: TUNE(0.15),
  hugOffsetY: TUNE(0.75),
  hugSpeedK: TUNE(0.75),
  hugPulseScale: TUNE(0.15),
  pulseIntervalSec: TUNE(3.0),
  pulseBrightSec: TUNE(0.6),
  pulseHaloSizeM: TUNE(0.52),
  collarLocalPos: TUNE<[number, number, number]>([0.05, 0.37, 0.24]),
  ventPassZ: TUNE(-1.25),
  normalZ: TUNE(0.25),
};

export const SCANNER_TUNE = {
  defaultHalfWidthM: TUNE(0.9),
  defaultPeriodSec: TUNE(6.0),
  defaultEndPauseSec: TUNE(0.6),
  detectBrightThreshold: TUNE(0.5),
  caughtFreezeSec: TUNE(0.8),
  alertBlinkHz: TUNE(10),
  beamHeightM: TUNE(5.4),
  beamZ: TUNE(0.05),
  poolLengthM: TUNE(2.4),
  poolY: TUNE(0.025),
  beamBaseAlpha: TUNE(0.26),
  beamPulseBoost: TUNE(0.22),
  poolBaseAlpha: TUNE(0.48),
};

export const LV2_PUZZLE_TUNE = {
  anyaCrawlH: TUNE(0.5),
  smallGapHeightM: TUNE(0.5 - 0.08),
  doorOpenSec: TUNE(0.6),
  doorSolidThreshold: TUNE(0.9),
  doorSafePadM: TUNE(0.12),
  plateDepressY: TUNE(0.03),
  plateTouchTolY: TUNE(0.25),
  doorWidthM: TUNE(1.2),
  doorSlideH: TUNE(2.6),
  wallHeightM: TUNE(5.5),
};

export const LV2_PROP_TUNE = {
  wallDepthM: TUNE(2.4),
  wallZ: TUNE(-0.2),
  frameSideW: TUNE(0.14),
  slabInsetW: TUNE(0.16),
  slabDepthM: TUNE(1.9),
  slabZ: TUNE(-0.1),
  ribStepY: TUNE(0.55),
  ribH: TUNE(0.05),
  edgeStripW: TUNE(0.045),
  edgeStripD: TUNE(0.05),
  edgeFrontZ: TUNE(1.01),
  beaconW: TUNE(0.14),
  beaconH: TUNE(0.36),
  beaconD: TUNE(0.18),
  beaconZ: TUNE(0.96),
  ventBarsStepX: TUNE(0.16),
  ventBarW: TUNE(0.045),
  ventBarD: TUNE(0.12),
  ventFrontZ: TUNE(0.88),
  plateBasePadW: TUNE(0.14),
  plateBaseH: TUNE(0.04),
  plateBaseD: TUNE(1.4),
  platePadH: TUNE(0.045),
  platePadD: TUNE(1.2),
  platePadBaseY: TUNE(0.055),
  pillarW: TUNE(0.46),
  pillarH: TUNE(5.5),
  pillarD: TUNE(0.46),
  pillarZ: TUNE(-1.65),
};

export const LV2_KEYS = {
  whistleCode: "KeyV" as const,
  holdCode: "KeyB" as const,
  hugCode: "KeyH" as const,
};

export const LV2_COLORS = {
  wallFieldHex: "#0E1A26",
  edgeGlowHex: "#5E819D",
  doorBodyHex: "#1C2834",
  doorFrameHex: "#0E1A26",
  doorClosedHex: "#FF3B35",
  doorOpenHex: "#4EE0C6",
  ventSteelHex: "#0E1A26",
  ventBarsHex: "#263646",
  plateBaseHex: "#15212C",
  plateLineIdleHex: "#284452",
  plateLineActiveHex: "#4EE0C6",
  pulseHex: "#6FE3FF",
  scannerBeamHex: "#4EE0C6",
  scannerAlertHex: "#B82925",
};
