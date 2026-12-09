// Pemindai resonansi Level 2 (murni, tanpa Three.js): pita bergerak bolak-balik deterministik, deteksi denyut kalung Boku.
import type { LevelData, LevelScanner } from "../levels/LevelSchema";
import { SCANNER_TUNE as T } from "../levels/level2Tune";
import type { ResonancePulse } from "./ResonancePulse";

export type ScannerRuntime = {
  def: LevelScanner;
  x0: number;
  x1: number;
  periodSec: number;
  endPauseSec: number;
  halfWidthM: number;
  x: number;
  triggered: boolean;
};

export function scannerBandX(s: { x0: number; x1: number; periodSec: number; endPauseSec: number }, timeSec: number): number {
  const half = s.periodSec / 2;
  const travel = Math.max(0.01, half - s.endPauseSec);
  const ph = ((timeSec % s.periodSec) + s.periodSec) % s.periodSec;
  const forward = ph < half;
  const local = forward ? ph : ph - half;
  const k = Math.min(1, local / travel);
  const e = 0.5 - 0.5 * Math.cos(Math.PI * k);
  const u = forward ? e : 1 - e;
  return s.x0 + (s.x1 - s.x0) * u;
}

export class ResonanceScanner {
  readonly items: ScannerRuntime[];

  constructor(level: LevelData) {
    this.items = (level.scanners ?? []).map((def) => {
      const x0 = def.x0 ?? def.x ?? 0;
      const x1 = def.x1 ?? def.x ?? x0;
      return {
        def,
        x0,
        x1,
        periodSec: def.periodSec ?? T.defaultPeriodSec,
        endPauseSec: def.endPauseSec ?? T.defaultEndPauseSec,
        halfWidthM: def.halfWidthM ?? T.defaultHalfWidthM,
        x: x0,
        triggered: false,
      };
    });
  }

  update(timeSec: number, bokuX: number, pulse: ResonancePulse): boolean {
    let detected = false;
    const activePulse = !pulse.muffled && pulse.bright(timeSec) > T.detectBrightThreshold;
    for (const s of this.items) {
      s.x = scannerBandX(s, timeSec);
      s.triggered = activePulse && Math.abs(s.x - bokuX) <= s.halfWidthM;
      if (s.triggered) detected = true;
    }
    return detected;
  }

  clearAlert(): void {
    for (const s of this.items) s.triggered = false;
  }
}
