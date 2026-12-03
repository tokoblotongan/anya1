// Skema TypeScript resmi untuk data level game ANYA (2.5D Stealth-Platformer)
// Tambahan dari versi kontrak: PropKind "footprints" | "warehouse" | "gate" | "bunker"
// (dibutuhkan untuk jejak kaki, gudang, gerbang hidrolik, dan terowongan Level 1).
// Tambahan Prompt 1: LevelSegment.look (bingkai depan, kabut, hujan per segmen).

export type Vec2 = { x: number; y: number };

export type PlayerDimensions = {
  standH: number;
  crouchH: number;
  crawlH: number;
};

export type FrameKind = "forest" | "pipes" | "industrial" | "bunker";
export const FRAME_KINDS: readonly FrameKind[] = ["forest", "pipes", "industrial", "bunker"];

/** Tampilan per segmen (opsional): jenis bingkai depan + pengganti kepadatan kabut/hujan. */
export type SegmentLook = {
  frame: FrameKind;
  fogDensity?: number;
  rainDensity?: number; // 0..1, pengali jumlah tetes bila look.rain aktif
  puddleDensity?: number; // 0..1, pengali genangan di parit
  dripRate?: number; // 0..1, pengali tetesan air dari pipa
};

export type LevelSegment = {
  id: string;
  name: string;
  x0: number;
  x1: number;
  teaches: string[];
  look?: SegmentLook;
};

export type PlatformKind = "ground" | "roof" | "catwalk";

export type LevelPlatform = {
  id: string;
  kind: PlatformKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hangableLeftEdge?: boolean;
};

export type LevelHazard = {
  id: string;
  kind: "water";
  x: number;
  w: number;
  depth: number;
  onEnter: "respawn";
};

export type PropKind =
  | "poster_post"
  | "fence_gap"
  | "cages"
  | "barrel"
  | "sack_pile"
  | "tower"
  | "crate"
  | "truck"
  | "quarantine_cage"
  | "drain"
  | "footprints"
  | "warehouse"
  | "gate"
  | "bunker";

export type InteractableAction = "rescueDog" | "unlockGate";

export type LevelProp = {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  w: number;
  h: number;
  hideSpot?: boolean;
  pushable?: boolean;
  crawlUnderClearance?: number;
  blocksSight?: boolean;
  interactable?: InteractableAction;
};

export type LevelSearchlight = {
  id: string;
  pivot: Vec2;
  enabled: boolean;
  aim: { fromX: number; toX: number; groundY: number };
  sweepPeriodSec: number;
  endPauseSec: number;
  spotRadius: number;
};

export type LevelSentry = {
  id: string;
  enabled: boolean;
  walkwayY: number;
  patrol: { xMin: number; xMax: number; speed: number; waitSec: number };
  vision: { rangeM: number; fovDeg: number; aimDownDeg: number };
};

export type LevelCheckpoint = { id: string; x: number; y: number };

export type LevelTrigger = {
  id: string;
  kind: "gateClose" | "levelEnd";
  x: number;
  w: number;
};

export type LevelRules = {
  caughtAfterLitSec: number;
  noiseRadiusM: { run: number; walk: number; sneak: number };
  respawnFadeSec: number;
  caughtBy: ("light" | "sentry")[];
};

export type ParallaxLayer = {
  id: string;
  role: "fg_silhouette" | "play" | "bg_haze";
  parallax: number;
};

export type XFilesPalette = {
  fgSilhouetteHex: string;
  playGroundHex: string;
  bgFogTopHex: string;
  bgFogHorizonHex: string;
  keyLightColdHex: string;
  rimLightBlueHex: string;
  playerAccentHex: string;
  hazardAccentHex: string;
};

export type LevelLook = {
  layers: ParallaxLayer[];
  rain: boolean;
  fogDensity: number;
  paletteNote?: string;
  palette: XFilesPalette;
  cameraFollow: { lookAheadM: number; viewWidthM: number };
};

export type LevelData = {
  id: string;
  name: string;
  bounds: { minX: number; maxX: number; killY: number };
  player: PlayerDimensions;
  spawn: Vec2;
  segments: LevelSegment[];
  platforms: LevelPlatform[];
  hazards: LevelHazard[];
  props: LevelProp[];
  searchlights: LevelSearchlight[];
  sentries: LevelSentry[];
  checkpoints: LevelCheckpoint[];
  triggers: LevelTrigger[];
  rules: LevelRules;
  look: LevelLook;
};

/** Validasi ringan saat memuat JSON: gagal cepat bila data rusak. */
export function assertLevelData(d: LevelData): LevelData {
  const need = ["platforms", "props", "searchlights", "sentries", "checkpoints", "triggers"] as const;
  for (const k of need) {
    if (!Array.isArray(d[k])) throw new Error(`Level ${d.id}: field "${k}" harus array`);
  }
  if (d.checkpoints.length === 0) throw new Error(`Level ${d.id}: minimal 1 checkpoint`);
  const ids = new Set<string>();
  for (const p of [...d.platforms, ...d.props]) {
    if (ids.has(p.id)) throw new Error(`Level ${d.id}: id ganda "${p.id}"`);
    ids.add(p.id);
    if (p.w < 0 || p.h < 0) throw new Error(`Level ${d.id}: ukuran negatif pada "${p.id}"`);
  }
  if (Array.isArray(d.segments)) {
    for (const s of d.segments) {
      const l = s.look;
      if (!l) continue;
      if (!FRAME_KINDS.includes(l.frame)) throw new Error(`Level ${d.id}: segmen "${s.id}" look.frame tidak dikenal "${String(l.frame)}"`);
      if (l.fogDensity !== undefined && !(l.fogDensity >= 0)) throw new Error(`Level ${d.id}: segmen "${s.id}" fogDensity harus >= 0`);
      if (l.rainDensity !== undefined && !(l.rainDensity >= 0 && l.rainDensity <= 1)) throw new Error(`Level ${d.id}: segmen "${s.id}" rainDensity harus 0..1`);
      if (l.puddleDensity !== undefined && !(l.puddleDensity >= 0 && l.puddleDensity <= 1)) throw new Error(`Level ${d.id}: segmen "${s.id}" puddleDensity harus 0..1`);
      if (l.dripRate !== undefined && !(l.dripRate >= 0 && l.dripRate <= 1)) throw new Error(`Level ${d.id}: segmen "${s.id}" dripRate harus 0..1`);
    }
  }
  return d;
}
