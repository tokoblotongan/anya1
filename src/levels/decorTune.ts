// Konstanta TUNE dekor lorong Level 2: anggaran GPU, kedalaman Z, warna terbatas, tema zona, dan pose gendong.
const TUNE = <T>(v: T): T => v;

export type DecorTheme = "servis" | "selokan" | "kandang" | "gema" | "pelarian";

export type DecorZoneDef = {
  x0: number;
  x1: number;
  theme: DecorTheme;
};

export type DecorHintKind = "hint_plate" | "hint_carry" | "hint_scanner";

export type DecorHintDef = {
  kind: DecorHintKind;
  x: number;
  y: number;
  scale?: number;
};

export type DecorConfig = {
  seed: number;
  zones: DecorZoneDef[];
  hints?: DecorHintDef[];
};

export const DECOR_BUDGET = {
  maxMeshes: TUNE(40),
  maxInstances: TUNE(1200),
  activeRadiusM: TUNE(24),
  maxSteamSources: TUNE(8),
  maxDrips: TUNE(28),
  maxSparks: TUNE(10),
  maxRipples: TUNE(16),
};

export const DECOR_LAYOUT_TUNE = {
  backWallZ: TUNE(-3.04),
  decalZ: TUNE(-3.035),
  pipeBackZ: TUNE(-2.65),
  pipeMidZ: TUNE(-1.45),
  trayZ: TUNE(-1.1),
  ceilingY: TUNE(5.5),
  ceilBandMinY: TUNE(4.8),
  ceilPipeZ: TUNE(0.28),
  cableSagZMin: TUNE(-0.85),
  cableSagZMax: TUNE(0.32),
  plateExclPadM: TUNE(1.5),
  wallExclPadM: TUNE(0.35),
  pipeRadialSegs: TUNE(8),
  pipeRadiusMin: TUNE(0.08),
  pipeRadiusMax: TUNE(0.22),
  bracketStepM: TUNE(2.0),
  flangeStepM: TUNE(4.5),
  valveStepM: TUNE(12.0),
  pipeMinLenM: TUNE(3.0),
  pipeMaxLenM: TUNE(11.0),
  elbowHeightM: TUNE(1.1),
  trayHeightY: TUNE(5.18),
  trayWidthM: TUNE(0.45),
  trayThicknessM: TUNE(0.06),
  cableRadiusM: TUNE(0.016),
  cableSpanMinM: TUNE(1.4),
  cableSpanMaxM: TUNE(3.2),
  cableSagMinM: TUNE(0.22),
  cableSagMaxM: TUNE(0.58),
  junctionW: TUNE(0.42),
  junctionH: TUNE(0.54),
  junctionD: TUNE(0.18),
  junctionY: TUNE(2.15),
  neonLenM: TUNE(1.45),
  neonRadiusM: TUNE(0.032),
  neonY: TUNE(5.32),
  stainWidthM: TUNE(0.42),
  stainHeightM: TUNE(2.4),
  puddleWidthM: TUNE(1.8),
  puddleDepthM: TUNE(1.1),
  puddleY: TUNE(0.015),
  graffitiBaseSizeM: TUNE(1.35),
  graffitiMinY: TUNE(0.95),
  graffitiMaxY: TUNE(2.65),
  hintDefaultScale: TUNE(1.0),
};

export const DECOR_LIGHT_TUNE = {
  decorGlowMax: TUNE(0.25),
  decorScannerDim: TUNE(0.5),
  graffitiOpacityMin: TUNE(0.35),
  graffitiOpacityMax: TUNE(0.7),
  stainOpacity: TUNE(0.42),
  puddleOpacity: TUNE(0.16),
  dripOpacity: TUNE(0.24),
  steamOpacity: TUNE(0.16),
  sparkOpacity: TUNE(0.25),
  neonOpacity: TUNE(0.22),
  ledOpacity: TUNE(0.25),
};

export const DECOR_FX_TUNE = {
  cableSwaySpeed: TUNE(1.35),
  cableSwayRad: TUNE(0.045),
  dripSpeedMps: TUNE(5.8),
  dripLengthM: TUNE(0.24),
  dripWidthM: TUNE(0.022),
  rippleDurationSec: TUNE(0.55),
  rippleMaxScaleM: TUNE(0.62),
  steamRiseMps: TUNE(0.55),
  steamLifeSec: TUNE(2.6),
  steamSizeM: TUNE(0.95),
  sparkDurationSec: TUNE(0.12),
  sparkIntervalMinSec: TUNE(1.8),
  sparkIntervalMaxSec: TUNE(5.2),
  sparkSizeM: TUNE(0.32),
  ledBlinkHz: TUNE(1.4),
  neonFlickerHz: TUNE(17.0),
};

export const DECOR_GRAFFITI_TUNE = {
  atlasSizePx: TUNE(1024),
  cols: TUNE(4),
  rows: TUNE(4),
  speckCount: TUNE(420),
  oversprayCount: TUNE(180),
  dripLinesMax: TUNE(4),
  dripLenFrac: TUNE(0.16),
};

export const DECOR_COLORS = {
  silhouetteHex: "#040910",
  wallDarkHex: "#0E1A26",
  pipeBodyHex: "#152536",
  pipeDarkHex: "#0E1A26",
  pipeRimHex: "#5E819D",
  metalMidHex: "#233B52",
  paintPaleHex: "#9FB8C8",
  cyanDimHex: "#4F7F7A",
  iceRareHex: "#CBEAF8",
};

export type ThemeDensity = {
  pipeDensity: number;
  trayDensity: number;
  cableDensity: number;
  junctionCount: number;
  sparkChance: number;
  neonDensity: number;
  neonLiveRatio: number;
  dripDensity: number;
  puddleDensity: number;
  steamDensity: number;
  stainDensity: number;
  graffitiDensity: number;
  graffitiPool: readonly string[];
};

export const THEME_DENSITIES: Record<DecorTheme, ThemeDensity> = {
  servis: {
    pipeDensity: 0.9,
    trayDensity: 0.95,
    cableDensity: 0.35,
    junctionCount: 3,
    sparkChance: 0.0,
    neonDensity: 0.65,
    neonLiveRatio: 0.6,
    dripDensity: 0.08,
    puddleDensity: 0.08,
    steamDensity: 0.05,
    stainDensity: 0.25,
    graffitiDensity: 0.18,
    graffitiPool: ["arrow_right", "bolt", "scribble_loops"],
  },
  selokan: {
    pipeDensity: 0.75,
    trayDensity: 0.45,
    cableDensity: 0.4,
    junctionCount: 2,
    sparkChance: 0.0,
    neonDensity: 0.45,
    neonLiveRatio: 0.35,
    dripDensity: 0.85,
    puddleDensity: 0.85,
    steamDensity: 0.75,
    stainDensity: 0.9,
    graffitiDensity: 0.45,
    graffitiPool: ["spiral_echo", "arrow_right", "eye_open", "scribble_loops"],
  },
  kandang: {
    pipeDensity: 0.28,
    trayDensity: 0.3,
    cableDensity: 0.3,
    junctionCount: 1,
    sparkChance: 0.0,
    neonDensity: 0.4,
    neonLiveRatio: 0.3,
    dripDensity: 0.15,
    puddleDensity: 0.2,
    steamDensity: 0.1,
    stainDensity: 0.45,
    graffitiDensity: 0.95,
    graffitiPool: ["tally", "dog_stencil", "handprints", "scribble_loops", "eye_crossed"],
  },
  gema: {
    pipeDensity: 0.85,
    trayDensity: 0.65,
    cableDensity: 0.85,
    junctionCount: 2,
    sparkChance: 0.25,
    neonDensity: 0.6,
    neonLiveRatio: 0.15,
    dripDensity: 0.25,
    puddleDensity: 0.25,
    steamDensity: 0.2,
    stainDensity: 0.5,
    graffitiDensity: 0.24,
    graffitiPool: ["spiral_echo", "eye_open", "eye_crossed"],
  },
  pelarian: {
    pipeDensity: 0.9,
    trayDensity: 0.75,
    cableDensity: 0.75,
    junctionCount: 4,
    sparkChance: 0.75,
    neonDensity: 0.55,
    neonLiveRatio: 0.35,
    dripDensity: 0.35,
    puddleDensity: 0.3,
    steamDensity: 0.85,
    stainDensity: 0.55,
    graffitiDensity: 0.72,
    graffitiPool: ["arrow_right", "x_mark", "bolt", "dog_stencil", "scribble_loops"],
  },
};

export const CARRY_TUNE = {
  carryOffsetX: TUNE(0.10),
  carryOffsetY: TUNE(0.62),
  carryTiltDeg: TUNE(50),
  carryZ: TUNE(0.02),
};
