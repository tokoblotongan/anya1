// Tata letak dekor lorong Level 2 murni (tanpa GPU/DOM), deterministik dari benih mulberry32 & aturan eksklusi.
import {
  type DecorConfig, DECOR_BUDGET, DECOR_LAYOUT_TUNE as L, DECOR_LIGHT_TUNE as LT,
  type DecorTheme, THEME_DENSITIES,
} from "../levels/decorTune";
import type { LevelData } from "../levels/LevelSchema";

export type DecorKind =
  | "pipeRun" | "bracket" | "flange" | "valve" | "conduit" | "cableTray"
  | "cableSag" | "junctionBox" | "neonTube" | "drip" | "puddle" | "steam" | "stain" | "graffiti";

export type DecorPlacement = {
  kind: DecorKind;
  theme: DecorTheme;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  r: number;
  variant: string;
  dim: number;
  phase: number;
  active: boolean;
  tint: number;
};

export type ExclRange = { x0: number; x1: number; kind: "structure" | "plate" };
export type ScannerSpan = { x0: number; x1: number };

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDecorExclusions(level: LevelData): { exclusions: ExclRange[]; scanners: ScannerSpan[] } {
  const exclusions: ExclRange[] = [];
  const padW = L.wallExclPadM;
  for (const d of level.doors ?? []) {
    exclusions.push({ x0: d.x - padW, x1: d.x + d.w + padW, kind: "structure" });
  }
  for (const g of level.smallGaps ?? []) {
    const gx0 = g.wallX0 ?? g.x;
    const gx1 = g.wallX1 ?? (g.x + g.w);
    exclusions.push({ x0: gx0 - padW, x1: gx1 + padW, kind: "structure" });
  }
  for (const pl of level.platforms) {
    if (pl.kind === "ground" || pl.y >= L.ceilingY - 0.1) continue;
    exclusions.push({ x0: pl.x - padW, x1: pl.x + pl.w + padW, kind: "structure" });
  }
  for (const p of level.pressurePlates ?? []) {
    const pw = p.w ?? 1;
    exclusions.push({ x0: p.x - L.plateExclPadM, x1: p.x + pw + L.plateExclPadM, kind: "plate" });
  }
  const scanners: ScannerSpan[] = (level.scanners ?? []).map((s) => ({
    x0: s.x0 ?? s.x ?? 0,
    x1: s.x1 ?? s.x ?? 0,
  }));
  return { exclusions, scanners };
}

function blocked(x0: number, x1: number, ex: readonly ExclRange[]): boolean {
  for (const e of ex) if (x1 > e.x0 && x0 < e.x1) return true;
  return false;
}

function inScanner(x: number, scanners: readonly ScannerSpan[]): boolean {
  for (const s of scanners) if (x >= s.x0 && x <= s.x1) return true;
  return false;
}

export function layoutDecor(
  cfg: DecorConfig,
  bounds: { minX: number; maxX: number },
  exclusions: readonly ExclRange[],
  seed: number,
  scanners: readonly ScannerSpan[] = [],
): DecorPlacement[] {
  const rng = mulberry32((seed ^ cfg.seed) >>> 0);
  const out: DecorPlacement[] = [];
  const minX = Math.max(0, bounds.minX);
  const maxX = Math.min(150, bounds.maxX);
  const clampX = (x: number) => Math.max(minX + 0.1, Math.min(maxX - 0.1, x));

  const push = (p: DecorPlacement): boolean => {
    if (out.length >= DECOR_BUDGET.maxInstances) return false;
    if (p.x < minX || p.x > maxX) return false;
    const isCeilFront = p.z > -0.35;
    if (isCeilFront && p.y < L.ceilBandMinY) return false;
    const hw = Math.max(0.05, p.w * 0.5);
    if (blocked(p.x - hw, p.x + hw, exclusions)) return false;
    out.push(p);
    return true;
  };

  for (const z of cfg.zones) {
    const zx0 = Math.max(minX + 0.4, z.x0);
    const zx1 = Math.min(maxX - 0.4, z.x1);
    if (zx1 <= zx0 + 1) continue;
    const d = THEME_DENSITIES[z.theme];
    const span = zx1 - zx0;

    // 1. Pipa air + flange + braket + katup roda + sambungan uap/tetesan
    let zoneHasPipe = false;
    const pipeRows = d.pipeDensity > 0.7 ? 2 : 1;
    for (let row = 0; row < pipeRows; row++) {
      let cx = zx0 + rng() * 1.4;
      const baseY = row === 0 ? 3.35 + rng() * 0.55 : 4.25 + rng() * 0.45;
      const baseZ = row === 0 ? L.pipeBackZ : L.pipeMidZ;
      while (cx < zx1 - L.pipeMinLenM) {
        const len = Math.min(zx1 - cx, L.pipeMinLenM + rng() * (L.pipeMaxLenM - L.pipeMinLenM));
        const rad = L.pipeRadiusMin + rng() * (L.pipeRadiusMax - L.pipeRadiusMin) * (z.theme === "gema" ? 1.0 : 0.75);
        const mid = cx + len / 2;
        const dim = inScanner(mid, scanners) ? LT.decorScannerDim : 1;
        if (rng() <= d.pipeDensity && push({
          kind: "pipeRun", theme: z.theme, x: mid, y: baseY, z: baseZ, w: len, h: 0, r: rad,
          variant: row === 0 ? "main" : "upper", dim, phase: rng(), active: true, tint: row,
        })) {
          zoneHasPipe = true;
          for (let fx = cx + L.flangeStepM * 0.5; fx < cx + len - 0.4; fx += L.flangeStepM) {
            push({ kind: "flange", theme: z.theme, x: fx, y: baseY, z: baseZ, w: 0.14, h: 0, r: rad * 1.42, variant: "ring", dim, phase: rng(), active: true, tint: 0 });
          }
          for (let bx = cx + 0.8; bx < cx + len - 0.5; bx += L.bracketStepM) {
            push({ kind: "bracket", theme: z.theme, x: bx, y: baseY, z: baseZ - 0.18, w: 0.12, h: 0.36, r: rad, variant: "wall", dim, phase: rng(), active: true, tint: 0 });
          }
          if (len > 4.5 && rng() < 0.45) {
            push({ kind: "pipeRun", theme: z.theme, x: cx + len - 0.2, y: baseY + L.elbowHeightM / 2, z: baseZ, w: L.elbowHeightM, h: 1, r: rad * 0.85, variant: "riser", dim, phase: rng(), active: true, tint: 1 });
          }
          if (len >= L.valveStepM * 0.55 && rng() < 0.65) {
            push({ kind: "valve", theme: z.theme, x: mid, y: baseY - rad * 1.2, z: baseZ + rad + 0.08, w: 0.36, h: 0, r: 0.18, variant: "wheel", dim, phase: rng(), active: true, tint: 0 });
          }
          if (!inScanner(mid, scanners) && rng() < d.dripDensity) {
            push({ kind: "drip", theme: z.theme, x: mid, y: baseY - rad, z: baseZ + 0.05, w: 0.1, h: baseY - rad, r: 0.02, variant: "drop", dim: 1, phase: rng() * 5, active: true, tint: 0 });
            if (rng() < d.puddleDensity) {
              push({ kind: "puddle", theme: z.theme, x: mid, y: L.puddleY, z: baseZ + 0.25, w: L.puddleWidthM, h: L.puddleDepthM, r: 0, variant: "sheen", dim: 1, phase: rng(), active: true, tint: 0 });
            }
          }
          if (!inScanner(cx + 1.2, scanners) && rng() < d.steamDensity) {
            push({ kind: "steam", theme: z.theme, x: cx + 1.2, y: Math.min(3.2, baseY - 0.2), z: baseZ + 0.12, w: 0.8, h: 1.6, r: 0.4, variant: "vent", dim: 1, phase: rng() * 6, active: true, tint: 0 });
          }
        }
        cx += len + 0.8 + rng() * 1.6;
      }
    }
    if (d.pipeDensity > 0 && !zoneHasPipe) {
      const len = L.pipeMinLenM + rng() * 1.5;
      const rad = L.pipeRadiusMin + rng() * (L.pipeRadiusMax - L.pipeRadiusMin) * 0.7;
      const baseY = 3.5 + rng() * 0.5;
      for (let step = 0; step < 6; step++) {
        const cx = zx0 + 0.6 + ((step * 0.17 + rng() * 0.1) % 0.75) * Math.max(1, span - len - 1.2);
        const mid = cx + len / 2;
        if (push({
          kind: "pipeRun", theme: z.theme, x: mid, y: baseY, z: L.pipeBackZ, w: len, h: 0, r: rad,
          variant: "main", dim: inScanner(mid, scanners) ? LT.decorScannerDim : 1, phase: rng(), active: true, tint: 0,
        })) {
          push({ kind: "bracket", theme: z.theme, x: mid, y: baseY, z: L.pipeBackZ - 0.18, w: 0.12, h: 0.36, r: rad, variant: "wall", dim: 1, phase: rng(), active: true, tint: 0 });
          break;
        }
      }
    }

    // 2. Nampan kabel & konduit di langit-langit
    for (let tx = zx0 + 1.5; tx < zx1 - 2.0; tx += 4.6) {
      if (rng() > d.trayDensity) continue;
      const w = Math.min(3.8, zx1 - tx);
      const dim = inScanner(tx + w / 2, scanners) ? LT.decorScannerDim : 1;
      push({ kind: "cableTray", theme: z.theme, x: tx + w / 2, y: L.trayHeightY, z: L.trayZ, w, h: L.trayThicknessM, r: L.trayWidthM, variant: "tray", dim, phase: rng(), active: true, tint: 0 });
      push({ kind: "conduit", theme: z.theme, x: tx + w / 2, y: L.trayHeightY + 0.16, z: L.backWallZ + 0.08, w, h: 0, r: 0.028, variant: "conduit", dim, phase: rng(), active: true, tint: 0 });
    }

    // 3. Kabel melorot menggantung (di zona langit-langit atas y >= ceilingY - 0.7)
    const cableSlots = Math.max(1, Math.floor((span / 5.5) * d.cableDensity));
    for (let i = 0; i < cableSlots; i++) {
      const cx = zx0 + ((i + 0.3 + rng() * 0.4) / cableSlots) * span;
      const cw = L.cableSpanMinM + rng() * (L.cableSpanMaxM - L.cableSpanMinM);
      const sag = L.cableSagMinM + rng() * (L.cableSagMaxM - L.cableSagMinM);
      const cz = L.cableSagZMin + rng() * (L.cableSagZMax - L.cableSagZMin);
      const broken = z.theme === "gema" && rng() < 0.55;
      push({
        kind: "cableSag", theme: z.theme, x: clampX(cx), y: L.ceilingY - 0.05, z: cz, w: cw, h: sag, r: L.cableRadiusM,
        variant: broken ? "broken" : "loop", dim: inScanner(cx, scanners) ? LT.decorScannerDim : 1, phase: rng() * 6.28, active: true, tint: 0,
      });
    }

    // 4. Kotak sambungan listrik + LED status / percikan api
    for (let j = 0; j < d.junctionCount; j++) {
      const jx = zx0 + ((j + 0.5) / Math.max(1, d.junctionCount)) * span + (rng() - 0.5) * 1.6;
      const dim = inScanner(jx, scanners) ? LT.decorScannerDim : 1;
      const live = rng() < d.neonLiveRatio + 0.25;
      const sparks = !inScanner(jx, scanners) && rng() < d.sparkChance;
      push({
        kind: "junctionBox", theme: z.theme, x: clampX(jx), y: L.junctionY + (rng() - 0.5) * 0.35, z: L.backWallZ + L.junctionD / 2,
        w: L.junctionW, h: L.junctionH, r: L.junctionD, variant: sparks ? "spark" : "box", dim, phase: rng() * 10, active: live, tint: 0,
      });
    }

    // 5. Tabung neon redup langit-langit
    for (let nx = zx0 + 2.2; nx < zx1 - 1.5; nx += 5.2) {
      if (rng() > d.neonDensity) continue;
      const live = rng() < d.neonLiveRatio;
      const dim = inScanner(nx, scanners) ? LT.decorScannerDim : 1;
      push({
        kind: "neonTube", theme: z.theme, x: nx, y: L.neonY, z: -0.95, w: L.neonLenM, h: 0, r: L.neonRadiusM,
        variant: live ? "flicker" : "dead", dim, phase: rng() * 12, active: live, tint: 0,
      });
    }

    // 6. Noda air vertikal & cat semprot (hanya simbol/gambar)
    const stainSlots = Math.max(1, Math.floor((span / 4.2) * d.stainDensity));
    for (let s = 0; s < stainSlots; s++) {
      const sx = zx0 + ((s + 0.2 + rng() * 0.6) / stainSlots) * span;
      push({
        kind: "stain", theme: z.theme, x: clampX(sx), y: 2.3 + rng() * 1.1, z: L.decalZ,
        w: L.stainWidthM * (0.7 + rng() * 0.8), h: L.stainHeightM * (0.7 + rng() * 0.6), r: 0,
        variant: "streak", dim: inScanner(sx, scanners) ? LT.decorScannerDim : 1, phase: rng(), active: true, tint: 0,
      });
    }

    let zoneHasGraf = false;
    const grafSlots = Math.max(1, Math.floor((span / 3.8) * d.graffitiDensity));
    for (let g = 0; g < grafSlots; g++) {
      const gx = zx0 + ((g + 0.25 + rng() * 0.5) / grafSlots) * span;
      const symbol = d.graffitiPool[Math.floor(rng() * d.graffitiPool.length) % d.graffitiPool.length]!;
      const sz = L.graffitiBaseSizeM * (0.75 + rng() * 0.55);
      const gy = L.graffitiMinY + rng() * (L.graffitiMaxY - L.graffitiMinY);
      if (push({
        kind: "graffiti", theme: z.theme, x: clampX(gx), y: gy, z: L.decalZ + 0.003,
        w: sz, h: sz, r: (rng() - 0.5) * 0.14, variant: symbol,
        dim: inScanner(gx, scanners) ? LT.decorScannerDim : 1, phase: rng(), active: true, tint: rng() < 0.35 ? 1 : 0,
      })) zoneHasGraf = true;
    }
    if (d.graffitiDensity > 0 && !zoneHasGraf) {
      const symbol = d.graffitiPool[Math.floor(rng() * d.graffitiPool.length) % d.graffitiPool.length]!;
      const sz = L.graffitiBaseSizeM * (0.75 + rng() * 0.45);
      const gy = L.graffitiMinY + rng() * (L.graffitiMaxY - L.graffitiMinY);
      for (let step = 0; step < 8; step++) {
        const gx = zx0 + 1.0 + ((step + rng() * 0.5) / 8) * Math.max(1, span - 2.0);
        if (push({
          kind: "graffiti", theme: z.theme, x: clampX(gx), y: gy, z: L.decalZ + 0.003,
          w: sz, h: sz, r: (rng() - 0.5) * 0.14, variant: symbol,
          dim: inScanner(gx, scanners) ? LT.decorScannerDim : 1, phase: rng(), active: true, tint: 0,
        })) break;
      }
    }
  }

  // 7. Petunjuk tanpa kata eksplisit dari JSON
  for (const h of cfg.hints ?? []) {
    const sc = (h.scale ?? L.hintDefaultScale) * L.graffitiBaseSizeM;
    const dim = inScanner(h.x, scanners) ? LT.decorScannerDim : 1;
    out.push({
      kind: "graffiti", theme: "servis", x: clampX(h.x), y: h.y, z: L.decalZ + 0.005,
      w: sc, h: sc, r: 0, variant: h.kind, dim, phase: 0.5, active: true, tint: 0,
    });
  }

  return out;
}
