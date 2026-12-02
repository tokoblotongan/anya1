// Deteksi stealth (murni): lampu sorot menyapu, penjaga catwalk, titik sembunyi.
import type { LevelProp, LevelSearchlight, LevelSentry } from "../levels/LevelSchema";
import { DETECT_TUNE } from "../levels/levelConfig";
import type { PlayerState, Pose } from "./PlayerController";

/** Posisi x pusat sorotan di tanah pada waktu t (gerak cosinus + jeda di ujung). */
export function searchlightSpotX(l: LevelSearchlight, t: number): number {
  const half = l.sweepPeriodSec / 2;
  const travel = Math.max(0.01, half - l.endPauseSec);
  const ph = ((t % l.sweepPeriodSec) + l.sweepPeriodSec) % l.sweepPeriodSec;
  const forward = ph < half;
  const local = forward ? ph : ph - half;
  const k = Math.min(1, local / travel);
  const e = 0.5 - 0.5 * Math.cos(Math.PI * k);
  const u = forward ? e : 1 - e;
  return l.aim.fromX + (l.aim.toX - l.aim.fromX) * u;
}

/** Apakah Anya tersembunyi (jongkok/merangkak di balik prop, atau merangkak di kolong truk). */
export function isHidden(p: PlayerState, props: LevelProp[]): boolean {
  if (p.pose === "stand") return false;
  for (const pr of props) {
    const inX = p.x > pr.x - 0.05 && p.x < pr.x + pr.w + 0.05;
    if (!inX || p.y > pr.y + pr.h) continue;
    if (pr.hideSpot) return true;
    if (pr.blocksSight && pr.crawlUnderClearance !== undefined && p.pose === "crawl") return true;
  }
  return false;
}

export function litBySearchlight(l: LevelSearchlight, enabled: boolean, t: number, p: PlayerState, hidden: boolean): boolean {
  if (!enabled || hidden) return false;
  if (p.y > l.aim.groundY + 2.5) return false; // di atas atap: di luar jangkauan sorot
  return Math.abs(p.x - searchlightSpotX(l, t)) < l.spotRadius;
}

export type SentryState = {
  def: LevelSentry;
  x: number;
  dir: 1 | -1;
  wait: number;
};

export function createSentry(def: LevelSentry): SentryState {
  return { def, x: def.patrol.xMin, dir: 1, wait: 0 };
}

export function stepSentry(s: SentryState, dt: number): void {
  if (!s.def.enabled) return;
  if (s.wait > 0) {
    s.wait -= dt;
    return;
  }
  s.x += s.dir * s.def.patrol.speed * dt;
  if (s.x >= s.def.patrol.xMax) {
    s.x = s.def.patrol.xMax;
    s.dir = -1;
    s.wait = s.def.patrol.waitSec;
  } else if (s.x <= s.def.patrol.xMin) {
    s.x = s.def.patrol.xMin;
    s.dir = 1;
    s.wait = s.def.patrol.waitSec;
  }
}

export function sentryEye(s: SentryState): { x: number; y: number } {
  return { x: s.x + s.dir * 0.25, y: s.def.walkwayY + DETECT_TUNE.sentryEyeHeight };
}

/** Kerucut pandang senter: ke arah hadap, menunduk aimDownDeg ± fov/2. */
export function sentrySees(s: SentryState, p: PlayerState, playerH: number, hidden: boolean): boolean {
  if (!s.def.enabled || hidden) return false;
  const eye = sentryEye(s);
  const dx = p.x - eye.x;
  const dy = eye.y - (p.y + playerH * 0.5);
  if (Math.sign(dx) !== s.dir) return false;
  const dist = Math.hypot(dx, dy);
  if (dist > s.def.vision.rangeM) return false;
  const down = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
  const half = s.def.vision.fovDeg / 2;
  return down >= s.def.vision.aimDownDeg - half && down <= s.def.vision.aimDownDeg + half;
}

/** Suara langkah: penjaga menoleh bila Anya berlari/berjalan dalam radius bising. */
export function noiseRadius(p: PlayerState, run: boolean, radii: { run: number; walk: number; sneak: number }): number {
  if (Math.abs(p.vx) < 0.2 || !p.grounded) return 0;
  const pose: Pose = p.pose;
  if (pose !== "stand") return radii.sneak;
  return run && Math.abs(p.vx) > 3.2 ? radii.run : radii.walk;
}

export function hearNoise(s: SentryState, p: PlayerState, radius: number): boolean {
  if (radius <= 0 || !s.def.enabled) return false;
  const d = Math.hypot(p.x - s.x, (p.y - s.def.walkwayY) * 0.5);
  if (d > radius) return false;
  const toward: 1 | -1 = p.x >= s.x ? 1 : -1;
  if (toward !== s.dir) {
    s.dir = toward;
    s.wait = DETECT_TUNE.sentryAlertWaitSec;
    return true;
  }
  return false;
}
