// Kamera sinematik: easing lookAhead halus (smooth damp) dan "napas" kamera sangat kecil (maks 0,05 m).
// Pengikutan posisi tetap eksponensial seperti sebelumnya (CAMERA_TUNE.followLerp).
import { FEEL_TUNE as F } from "../levels/fxTune";
import { CAMERA_TUNE, PLAYER_TUNE, TERRAIN_TUNE } from "../levels/levelConfig";

export class CameraFeel {
  x: number;
  y: number;
  bx = 0; // napas, meter
  by = 0;
  private look = 0;
  private lookV = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  update(dt: number, px: number, py: number, vx: number, facing: 1 | -1, lookAheadM: number): void {
    const speedK = Math.min(1, Math.abs(vx) / PLAYER_TUNE.runSpeed);
    const target = facing * lookAheadM * (F.idleLookK + (1 - F.idleLookK) * speedK);
    const omega = 2 / Math.max(0.05, F.lookSmoothSec);
    const x = omega * dt;
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.look - target;
    const temp = (this.lookV + omega * change) * dt;
    this.lookV = (this.lookV - omega * temp) * e;
    this.look = target + (change + temp) * e;
    const k = 1 - Math.exp(-dt * CAMERA_TUNE.followLerp);
    this.x += (px + this.look - this.x) * k;
    if (TERRAIN_TUNE.enabled) {
      // Damping vertikal lebih lembut di bukit/lembah agar kamera tidak bergoyang; tetap identik saat datar (py=0)
      const targetY = py <= 1.0 ? py * TERRAIN_TUNE.camTerrainFollowK : Math.max(0, py * 0.7);
      const ky = 1 - Math.exp(-dt * CAMERA_TUNE.followLerp * 0.65);
      this.y += (targetY - this.y) * ky;
    } else {
      this.y += (Math.max(0, py * 0.7) - this.y) * k;
    }
  }

  /** Mengisi bx/by. Amplitudo dibatasi 0,05 m; tanpa rotasi, hanya geser. */
  breath(time: number): void {
    const ax = Math.min(0.05, F.breathAmpX), ay = Math.min(0.05, F.breathAmpY);
    this.by = ay * Math.sin((time * Math.PI * 2) / F.breathPeriodSec[0]);
    this.bx = ax * Math.sin((time * Math.PI * 2) / F.breathPeriodSec[1] + 1.3);
  }
}
