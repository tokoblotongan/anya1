// Pemutar 3 fase audio MP3 kawanan serigala (far, fence, chase) dengan fade halus & fallback aman.
import { FENCE_PATROL_TUNE as FP } from "../levels/levelConfig";

export type WolfAudioPhase = "silent" | "far" | "fence" | "chase";
type ActiveKey = Exclude<WolfAudioPhase, "silent">;

type TrackSlot = {
  el: HTMLAudioElement;
  vol: number;
  failed: boolean;
};

export class WolfAudioBank {
  private tracks: Record<ActiveKey, TrackSlot> | null = null;
  private current: WolfAudioPhase = "silent";

  /** Dipanggil dari interaksi pertama pengguna (AudioFX.start) untuk preload 3 MP3. */
  init(): void {
    if (this.tracks || typeof Audio === "undefined") return;
    const cfg = FP.audio;
    const mk = (url: string): TrackSlot => {
      const el = new Audio(url);
      el.preload = "auto";
      el.loop = true;
      el.volume = 0;
      const slot: TrackSlot = { el, vol: 0, failed: false };
      el.addEventListener("error", () => {
        slot.failed = true;
      });
      return slot;
    };
    this.tracks = {
      far: mk(cfg.farUrl),
      fence: mk(cfg.fenceUrl),
      chase: mk(cfg.chaseUrl),
    };
  }

  /**
   * Memperbarui fase & tingkat kedekatan (0..1).
   * Mengembalikan true jika MP3 aktif berbunyi, atau false bila harus jatuh ke fallback WebAudio sintetis.
   */
  update(dt: number, phase: WolfAudioPhase, proximity: number): boolean {
    if (!this.tracks) return false;
    this.current = phase;
    const cfg = FP.audio;
    const baseVols: Record<ActiveKey, number> = {
      far: cfg.farBaseVol,
      fence: cfg.fenceBaseVol,
      chase: cfg.chaseBaseVol,
    };
    const clampedProx = Math.max(0.15, Math.min(1, proximity));
    const fadeStep = dt > 0 ? Math.min(1, dt / Math.max(0.05, cfg.fadeSec)) : 1;

    let anyMp3Playing = false;
    (["far", "fence", "chase"] as ActiveKey[]).forEach((key) => {
      const slot = this.tracks![key];
      const isTarget = phase === key && !slot.failed;
      const targetVol = isTarget ? baseVols[key] * (key === "far" ? 1 : clampedProx) : 0;
      slot.vol += (targetVol - slot.vol) * fadeStep;
      if (slot.vol < 0.004) slot.vol = 0;
      slot.el.volume = Math.max(0, Math.min(1, slot.vol));

      if (isTarget && slot.el.paused) {
        slot.el.play().catch(() => {
          slot.failed = true;
        });
      } else if (!isTarget && slot.vol <= 0.004 && !slot.el.paused) {
        slot.el.pause();
        slot.el.currentTime = 0;
      }

      if (isTarget && !slot.failed && !slot.el.paused) {
        anyMp3Playing = true;
      }
    });

    if (phase === "silent") return true;
    return anyMp3Playing;
  }

  stopAll(): void {
    this.current = "silent";
    if (!this.tracks) return;
    (["far", "fence", "chase"] as ActiveKey[]).forEach((key) => {
      const slot = this.tracks![key];
      slot.vol = 0;
      slot.el.volume = 0;
      slot.el.pause();
      slot.el.currentTime = 0;
    });
  }

  dispose(): void {
    this.stopAll();
    if (!this.tracks) return;
    (["far", "fence", "chase"] as ActiveKey[]).forEach((key) => {
      const slot = this.tracks![key];
      slot.el.removeAttribute("src");
      slot.el.load();
    });
    this.tracks = null;
  }
}
