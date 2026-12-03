// Data look per segmen: bobot campuran (±blendM dari x pemain) dan info pandang kamera.
import * as THREE from "three";
import type { FrameKind, LevelData } from "../levels/LevelSchema";
import { FRAME_TUNE } from "../levels/levelConfig";

export type ViewInfo = {
  camX: number; // posisi x kamera sebenarnya (sudah di-clamp)
  camY: number; // posisi y kamera
  playerX: number;
  tanHalfW: number; // tan(fov/2) × aspect
  time: number;
  bottomSlope: number; // dy per meter jarak untuk tepi bawah layar (negatif)
};

export const defaultView = (camX: number, camY: number, time: number): ViewInfo => ({
  camX, camY, playerX: camX, tanHalfW: 0.21 * (16 / 9), time, bottomSlope: -0.286,
});

export const segFrame = (level: LevelData, i: number): FrameKind =>
  level.segments[i]?.look?.frame ?? (i === 0 ? "forest" : "industrial");

/** Bobot tiap segmen untuk x pemain: 1 di dalam, turun mulus ±blendM di batas; jumlah ≈ 1. */
export function segmentWeights(level: LevelData, x: number, out: number[] = []): number[] {
  const segs = level.segments;
  const B = FRAME_TUNE.blendM, last = segs.length - 1, ss = THREE.MathUtils.smoothstep;
  out.length = segs.length;
  for (let i = 0; i <= last; i++) {
    const s = segs[i]!;
    const lo = i === 0 ? 1 : ss(x, s.x0 - B, s.x0 + B);
    const hi = i === last ? 1 : 1 - ss(x, s.x1 - B, s.x1 + B);
    out[i] = lo * hi;
  }
  return out;
}

/** Kepadatan kabut, hujan, genangan parit, dan tetesan air hasil campuran dari bobot segmen. */
export function blendedLook(level: LevelData, w: number[]): { fog: number; rain: number; puddle: number; drip: number } {
  let sum = 0, fog = 0, rain = 0, puddle = 0, drip = 0;
  level.segments.forEach((s, i) => {
    const k = w[i] ?? 0;
    sum += k;
    fog += k * (s.look?.fogDensity ?? level.look.fogDensity);
    rain += k * (s.look?.rainDensity ?? 1);
    puddle += k * (s.look?.puddleDensity ?? 0);
    drip += k * (s.look?.dripRate ?? 0);
  });
  if (sum < 1e-4) return { fog: level.look.fogDensity, rain: 1, puddle: 0, drip: 0 };
  return { fog: fog / sum, rain: rain / sum, puddle: puddle / sum, drip: drip / sum };
}
