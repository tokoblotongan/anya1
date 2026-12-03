// Perapian tampilan 3B: bingkai kamera (kaki Anya di fraksi layar konsisten, kepala penjaga tetap utuh) dan kabut rendah.
import type * as THREE from "three";
import { CAMERA_TUNE } from "../levels/levelConfig";
import type { LevelData } from "../levels/LevelSchema";
import { POLISH_TUNE as T } from "../levels/polishTune";
import { GroundMist } from "./GroundMist";
import { blendedLook, segmentWeights } from "./SegmentLook";

type SentryLike = { x: number; def: { walkwayY: number; enabled?: boolean } };

export class ViewPolish {
  private mist: GroundMist;
  private w: number[] = [];
  private viewW = 16;
  private viewH = 8;
  private shift = 0;

  constructor(scene: THREE.Scene, private data: LevelData) {
    this.mist = new GroundMist(scene, data);
  }

  /** Ukuran pandang di bidang main (m), dari Level1Scene.resize(). */
  resize(viewW: number, viewH: number): void {
    this.viewW = viewW;
    this.viewH = viewH;
  }

  /**
   * Meter yang dikurangkan dari posisi dan titik bidik kamera agar kaki Anya berada pada T.footScreenFrac dari atas layar.
   * Bila ada penjaga aktif dalam pandangan dan kepalanya akan terpotong, geseran dikurangi (kamera naik).
   */
  camShift(dt: number, lookY: number, camX: number, sentries: readonly SentryLike[]): number {
    const desiredOffsetFromFoot = (T.footScreenFrac - 0.5) * this.viewH;
    let want = CAMERA_TUNE.lookAtAbovePlayer - desiredOffsetFromFoot;
    const top = lookY + this.viewH / 2 - T.headMargin;
    const half = this.viewW / 2 + 0.5;
    for (const s of sentries) {
      if (s.def.enabled === false || Math.abs(s.x - camX) > half) continue;
      want = Math.min(want, top - (s.def.walkwayY + T.sentryHeadM));
    }
    want = Math.max(want, -T.maxRiseM);
    this.shift += (want - this.shift) * (dt >= 1 ? 1 : 1 - Math.exp(-dt / T.shiftSmoothSec));
    return this.shift;
  }

  update(dt: number, time: number, camX: number, playerX = camX): void {
    const look = blendedLook(this.data, segmentWeights(this.data, playerX, this.w));
    const depthOffset = look.puddle * T.parit.mistDepthM;
    this.mist.update(dt, time, camX, depthOffset);
  }

  dispose(): void {
    this.mist.dispose();
  }
}
