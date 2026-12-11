// Skema TypeScript resmi untuk data level game ANYA (2.5D Stealth-Platformer)
// Tambahan dari versi kontrak: PropKind "footprints" | "warehouse" | "gate" | "bunker"
// (dibutuhkan untuk jejak kaki, gudang, gerbang hidrolik, dan terowongan Level 1).
// Tambahan Prompt 1: LevelSegment.look (bingkai depan, kabut, hujan per segmen).
// Tambahan Prompt 6A: terrain (titik kontrol medan + zona rata eksplisit).
import { TERRAIN_TUNE } from "./terrainTune";
import type { DecorConfig } from "./decorTune";
import { createTerrainSampler, type FlatZone, type TerrainControlPoint, type TerrainDef } from "./Terrain";

export type { TerrainControlPoint, FlatZone, TerrainDef };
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
  puddleZones?: { x: number; w: number; z?: number; d?: number }[]; // Prompt 5A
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
  | "bunker"
  | (string & {});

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

export type LevelMeta = { id?: string; indoor?: boolean };
export type LevelWeather = { rain?: boolean; puddles?: boolean };
export type LevelPressurePlate = { id: string; x: number; y: number; w?: number; targetDoorId?: string; by?: "anya" | "boku" | "both" };
export type LevelDoor = { id: string; x: number; y: number; w: number; h: number; sequence?: string[]; openDurationSec?: number; plateIds?: string[] };
export type LevelScanner = {
  id: string; x?: number; y?: number; x0?: number; x1?: number;
  periodSec?: number; endPauseSec?: number; halfWidthM?: number; rangeM?: number; collarReact?: boolean;
};
export type LevelSmallGap = {
  id: string; x: number; y: number; w: number; h: number;
  wallH?: number; wallX0?: number; wallX1?: number; doorId?: string; targetPlateId?: string; forActor?: "boku" | "anya";
};
export type LevelClimbable = { id: string; x: number; y: number; h: number; kind?: "ladder" | "pipe" };
export type LevelRisingWater = { id: string; x0: number; x1: number; minY: number; maxY: number; rateMps?: number };

export type LevelData = {
  id: string;
  name: string;
  meta?: LevelMeta;
  weather?: LevelWeather;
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
  terrain?: TerrainDef;
  ambient?: { enabled?: boolean };
  pressurePlates?: LevelPressurePlate[];
  doors?: LevelDoor[];
  scanners?: LevelScanner[];
  smallGaps?: LevelSmallGap[];
  climbables?: LevelClimbable[];
  risingWater?: LevelRisingWater;
  decor?: DecorConfig;
};

function assertTerrain(d: LevelData): void {
  const t = d.terrain;
  if (!t) return;
  if (!Array.isArray(t.points) || t.points.length < 2) {
    throw new Error(`Level ${d.id}: terrain.points minimal 2 titik`);
  }
  const segId = t.segmentId ?? "s1";
  const seg = d.segments.find((s) => s.id === segId);
  if (!seg) throw new Error(`Level ${d.id}: segmen terrain "${segId}" tidak ditemukan`);
  for (let i = 0; i < t.points.length; i++) {
    const pt = t.points[i];
    if (pt.x < seg.x0 || pt.x > seg.x1) {
      throw new Error(`Level ${d.id}: titik terrain x=${pt.x} di luar segmen "${segId}" [${seg.x0}, ${seg.x1}]`);
    }
    if (Math.abs(pt.y) > TERRAIN_TUNE.maxHeightM + 1e-6) {
      throw new Error(`Level ${d.id}: tinggi terrain |${pt.y}| melebihi maxHeightM (${TERRAIN_TUNE.maxHeightM})`);
    }
    if (i > 0 && pt.x <= t.points[i - 1].x) {
      throw new Error(`Level ${d.id}: titik terrain harus terurut naik pada x`);
    }
  }
  const sampler = createTerrainSampler(d, true);
  if (Math.abs(sampler.groundY(seg.x0)) > 1e-4 || Math.abs(sampler.groundY(seg.x1)) > 1e-4) {
    throw new Error(`Level ${d.id}: tepi terrain harus y=0`);
  }
  for (let x = seg.x0; x <= seg.x1; x += 0.1) {
    const y = sampler.groundY(x);
    if (Math.abs(y) > TERRAIN_TUNE.maxHeightM + 1e-3) {
      throw new Error(`Level ${d.id}: kurva terrain di x=${x.toFixed(1)} melewati maxHeightM`);
    }
    const { deg } = sampler.slopeDegAt(x);
    if (deg > TERRAIN_TUNE.maxSlopeDeg + 0.5) {
      throw new Error(`Level ${d.id}: kemiringan ${deg.toFixed(1)}° di x=${x.toFixed(1)} melebihi maxSlopeDeg (${TERRAIN_TUNE.maxSlopeDeg}°)`);
    }
  }
  for (const fz of sampler.flatZones) {
    for (let x = fz.x0; x <= fz.x1; x += 0.15) {
      if (Math.abs(sampler.groundY(x)) > 1e-5) {
        throw new Error(`Level ${d.id}: zona rata [${fz.x0.toFixed(2)}, ${fz.x1.toFixed(2)}] tidak rata di x=${x.toFixed(2)}`);
      }
    }
  }
}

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
  assertTerrain(d);
  return d;
}
