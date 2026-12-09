// Keadaan denyut kalung Boku yang deterministik terhadap waktu simulasi (dipakai BokuPulse & ResonanceScanner).
import { BOKU_TUNE } from "../levels/level2Tune";

export class ResonancePulse {
  muffled = false;
  private lastTimeSec = 0;

  update(timeSec: number): void {
    this.lastTimeSec = timeSec;
  }

  rawBright(timeSec = this.lastTimeSec): number {
    const interval = BOKU_TUNE.pulseIntervalSec;
    const brightSec = BOKU_TUNE.pulseBrightSec;
    const phase = ((timeSec % interval) + interval) % interval;
    if (phase >= brightSec) return 0;
    return Math.sin((Math.PI * phase) / brightSec);
  }

  bright(timeSec = this.lastTimeSec): number {
    const raw = this.rawBright(timeSec);
    return this.muffled ? raw * BOKU_TUNE.hugPulseScale : raw;
  }
}
