// Kurva ketinggian tanah deterministik (murni, tanpa Three.js).
import type { LevelData } from "./LevelSchema";
import { TERRAIN_TUNE } from "./terrainTune";

export type TerrainControlPoint = { x: number; y: number };
export type FlatZone = { x0: number; x1: number; reason?: string };
export type TerrainDef = {
  segmentId?: string;
  points: TerrainControlPoint[];
  flatZones?: FlatZone[];
};

const DEG = 180 / Math.PI;
const smooth01 = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** Turunkan zona rata otomatis dari entitas level agar celah pagar, tepi parit, dll. aman. */
export function deriveFlatZones(level: LevelData, pad = TERRAIN_TUNE.flatPaddingM): FlatZone[] {
  const raw: FlatZone[] = [];
  const add = (x0: number, x1: number, reason: string) => raw.push({ x0: x0 - pad, x1: x1 + pad, reason });

  for (const h of level.hazards) add(h.x, h.x + h.w, `hazard:${h.id}`);
  for (const c of level.checkpoints) add(c.x - 0.5, c.x + 0.5, `cp:${c.id}`);
  for (const s of level.sentries) {
    if (s.enabled) add(s.patrol.xMin, s.patrol.xMax, `sentry:${s.id}`);
  }
  for (const pl of level.platforms) {
    if (pl.kind !== "ground") add(pl.x, pl.x + pl.w, `plat:${pl.id}`);
  }
  for (const pr of level.props) {
    if (pr.kind === "footprints") continue;
    const important =
      pr.kind === "fence_gap" ||
      pr.kind === "gate" ||
      pr.kind === "quarantine_cage" ||
      pr.pushable ||
      pr.interactable !== undefined ||
      pr.crawlUnderClearance !== undefined;
    if (important) {
      // Celah merangkak & pagar diberi padding ekstra minimal 1,5 m + panjang tubuh merangkak di kedua sisi
      const extraPad = pr.kind === "fence_gap" || pr.crawlUnderClearance !== undefined ? Math.max(pad, 2.2) : pad;
      raw.push({ x0: pr.x - extraPad, x1: pr.x + pr.w + extraPad, reason: `prop:${pr.id}` });
    }
  }
  for (const fz of level.terrain?.flatZones ?? []) {
    raw.push({ x0: fz.x0, x1: fz.x1, reason: fz.reason ?? "explicit" });
  }

  raw.sort((a, b) => a.x0 - b.x0);
  const merged: FlatZone[] = [];
  for (const z of raw) {
    const last = merged[merged.length - 1];
    if (last && z.x0 <= last.x1) {
      last.x1 = Math.max(last.x1, z.x1);
      last.reason = `${last.reason}+${z.reason}`;
    } else {
      merged.push({ ...z });
    }
  }
  return merged;
}

/** Hitung tangen Fritsch-Carlson untuk interpolasi kubik monoton. */
function monotoneTangents(pts: TerrainControlPoint[]): number[] {
  const n = pts.length;
  const m = new Array<number>(n).fill(0);
  if (n < 2) return m;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-6, pts[i + 1].x - pts[i].x);
    d.push((pts[i + 1].y - pts[i].y) / dx);
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) * 0.5;
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[i] = tau * a * d[i];
      m[i + 1] = tau * b * d[i];
    }
  }
  return m;
}

export class TerrainSampler {
  readonly flatZones: FlatZone[];
  private readonly pts: TerrainControlPoint[];
  private readonly tangents: number[];
  private readonly segX0: number;
  private readonly segX1: number;
  private readonly active: boolean;

  constructor(level: LevelData, forceEnable?: boolean) {
    const def = level.terrain;
    const segId = def?.segmentId ?? "s1";
    const seg = level.segments.find((s) => s.id === segId) ?? level.segments[0];
    this.segX0 = seg?.x0 ?? 0;
    this.segX1 = seg?.x1 ?? 30;
    this.flatZones = deriveFlatZones(level);

    const rawPts = (def?.points ?? []).slice().sort((a, b) => a.x - b.x);
    if (rawPts.length >= 2) {
      const first = rawPts[0].x > this.segX0 ? [{ x: this.segX0, y: 0 }] : [];
      const last = rawPts[rawPts.length - 1].x < this.segX1 ? [{ x: this.segX1, y: 0 }] : [];
      this.pts = [...first, ...rawPts, ...last];
    } else {
      this.pts = [];
    }
    this.tangents = monotoneTangents(this.pts);
    this.active = (forceEnable ?? TERRAIN_TUNE.enabled) && this.pts.length >= 2;
  }

  isFlat(x: number): boolean {
    if (!this.active) return true;
    for (const z of this.flatZones) if (x >= z.x0 && x <= z.x1) return true;
    return false;
  }

  private flatWeight(x: number): number {
    const blend = Math.max(0.05, TERRAIN_TUNE.segmentBlendM);
    let w = smooth01((x - this.segX0) / blend) * smooth01((this.segX1 - x) / blend);
    for (const z of this.flatZones) {
      if (x >= z.x0 && x <= z.x1) return 0;
      const dist = x < z.x0 ? z.x0 - x : x - z.x1;
      if (dist < blend) w = Math.min(w, smooth01(dist / blend));
    }
    return w;
  }

  private rawCurveY(x: number): number {
    const n = this.pts.length;
    if (x <= this.pts[0].x) return this.pts[0].y;
    if (x >= this.pts[n - 1].x) return this.pts[n - 1].y;
    let i = 0;
    while (i < n - 2 && x > this.pts[i + 1].x) i++;
    const p0 = this.pts[i];
    const p1 = this.pts[i + 1];
    const dx = Math.max(1e-6, p1.x - p0.x);
    const t = (x - p0.x) / dx;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * p0.y + h10 * dx * this.tangents[i] + h01 * p1.y + h11 * dx * this.tangents[i + 1];
  }

  groundY(x: number): number {
    if (!this.active || x <= this.segX0 || x >= this.segX1) return 0;
    const y = this.rawCurveY(x) * this.flatWeight(x);
    return Math.abs(y) < 1e-6 ? 0 : y;
  }

  slopeAt(x: number): number {
    if (!this.active || x <= this.segX0 || x >= this.segX1) return 0;
    const h = 0.02;
    const m = (this.groundY(x + h) - this.groundY(x - h)) / (2 * h);
    return Math.abs(m) < 1e-5 ? 0 : m;
  }

  /** Sudut kemiringan absolut (derajat) dan tanda arah turun (+1 turun ke kanan, -1 turun ke kiri). */
  slopeDegAt(x: number): { deg: number; downhillDir: -1 | 0 | 1 } {
    const m = this.slopeAt(x);
    if (Math.abs(m) < 1e-4) return { deg: 0, downhillDir: 0 };
    return { deg: Math.atan(Math.abs(m)) * DEG, downhillDir: m < 0 ? 1 : -1 };
  }
}

export function createTerrainSampler(level: LevelData, forceEnable?: boolean): TerrainSampler {
  return new TerrainSampler(level, forceEnable);
}
