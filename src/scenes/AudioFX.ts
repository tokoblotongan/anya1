// Suara sintetis WebAudio + audio MP3 hujan lembut & 3 MP3 kawanan serigala dengan fallback aman.
import { WolfAudioBank, type WolfAudioPhase } from "./WolfAudioBank";

const RAIN_URL = "/assets/aistudio/rain_soft_de6cf9b4.mp3";
const RAIN_VOL = 0.55;

export type AudioAssetConfig = {
  rainUrl?: string | null;
  rainVol?: number;
  wolves?: boolean;
};

export class AudioFX {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private rainGain?: GainNode;
  private rainStarted = false;
  private alarmOsc: OscillatorNode | null = null;
  private barkCooldown = 3;
  private wolfBank: WolfAudioBank | null;
  private rainUrl: string | null;
  private rainVol: number;

  constructor(assets: AudioAssetConfig = {}) {
    this.rainUrl = assets.rainUrl === undefined ? RAIN_URL : assets.rainUrl;
    this.rainVol = assets.rainVol ?? RAIN_VOL;
    this.wolfBank = assets.wolves === false ? null : new WolfAudioBank();
  }

  /** Harus dipanggil dari gesture pengguna (kebijakan autoplay browser). */
  start(): void {
    this.wolfBank?.init();
    if (this.ctx) return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    if (this.rainUrl) {
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainGain.connect(this.master);
      void this.loadRainTrack();
    }
  }

  private async loadRainTrack(): Promise<void> {
    const c = this.ctx;
    if (!c || this.rainStarted || !this.rainUrl || !this.rainGain) return;
    this.rainStarted = true;
    try {
      const res = await fetch(this.rainUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await c.decodeAudioData(await res.arrayBuffer());
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.rainGain);
      src.start();
      const t = c.currentTime;
      this.rainGain.gain.setValueAtTime(0.0001, t);
      this.rainGain.gain.linearRampToValueAtTime(this.rainVol, t + 0.5);
    } catch {
      this.startSynthRain();
    }
  }

  private startSynthRain(): void {
    const c = this.ctx;
    if (!c || !this.rainGain) return;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      d[i] = last * 3 + w * 0.08;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    this.rainGain.gain.value = 0.35;
    src.connect(lp).connect(this.rainGain);
    src.start();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, muffle = 20000): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = muffle;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Gonggong kecil anjing Anya; muffled = terdengar dari balik dinding besi. */
  bark(muffled: boolean, vol = 0.25): void {
    const m = muffled ? 700 : 4000;
    this.tone(620, 0.12, "sawtooth", vol, 380, m);
    setTimeout(() => this.tone(560, 0.1, "sawtooth", vol * 0.8, 340, m), 170);
  }

  /** Memperbarui MP3 kawanan serigala per fase; mengembalikan true jika MP3 berjalan, false jika perlu fallback. */
  updateWolfAudio(dt: number, phase: WolfAudioPhase, proximity: number): boolean {
    return this.wolfBank ? this.wolfBank.update(dt, phase, proximity) : false;
  }

  /** Fallback WebAudio sintetis bila file MP3 gagal dimuat atau belum tersedia. */
  wolfPackBark(vol = 0.26, muffleHz = 1600, pitchShift = 1): void {
    const f1 = 235 * pitchShift;
    const f2 = 155 * pitchShift;
    this.tone(f1, 0.16, "sawtooth", vol, f1 * 0.58, muffleHz);
    this.tone(f2, 0.18, "triangle", vol * 0.8, f2 * 0.65, Math.min(muffleHz, 1100));
    setTimeout(() => {
      this.tone(f1 * 0.92, 0.14, "sawtooth", vol * 0.88, f1 * 0.54, muffleHz);
    }, 185);
  }

  /** Derak & denting kawat pagar saat kawanan serigala mengoyak pagar. */
  fenceRattle(vol = 0.12): void {
    this.tone(115, 0.11, "square", vol, 72, 950);
    setTimeout(() => this.tone(148, 0.09, "triangle", vol * 0.85, 84, 1100), 85);
  }

  /** Dipanggil tiap frame: gonggongan tertahan memandu pemain mendekati gudang. */
  tickBarkHint(dt: number, distToDog: number, dogFree: boolean): void {
    if (!this.ctx || dogFree || distToDog > 45) return;
    this.barkCooldown -= dt;
    if (this.barkCooldown > 0) return;
    this.barkCooldown = 4 + Math.random() * 3;
    this.bark(true, Math.max(0.03, 0.3 * (1 - distToDog / 45)));
  }

  setAlarm(on: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (on && !this.alarmOsc) {
      const o = c.createOscillator();
      const lfo = c.createOscillator();
      const lg = c.createGain();
      const g = c.createGain();
      o.type = "square";
      o.frequency.value = 520;
      lfo.frequency.value = 1.6;
      lg.gain.value = 140;
      lfo.connect(lg).connect(o.frequency);
      g.gain.value = 0.035;
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1200;
      o.connect(f).connect(g).connect(this.master);
      o.start();
      lfo.start();
      this.alarmOsc = o;
    } else if (!on && this.alarmOsc) {
      this.alarmOsc.stop();
      this.alarmOsc = null;
    }
  }

  stopAll(): void {
    this.wolfBank?.stopAll();
    this.setAlarm(false);
  }

  dispose(): void {
    this.stopAll();
    this.wolfBank?.dispose();
  }

  setPaused(paused: boolean): void {
    if (!this.ctx) return;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
  }

  step(soft: boolean): void { this.tone(soft ? 140 : 190, 0.06, "triangle", soft ? 0.03 : 0.06, 90, 900); }
  caught(): void { this.stopAll(); this.tone(220, 0.9, "sawtooth", 0.18, 55, 900); }
  splash(): void { this.stopAll(); this.tone(300, 0.5, "triangle", 0.2, 60, 1400); }
  rescue(): void { this.bark(false, 0.3); setTimeout(() => this.tone(880, 0.5, "sine", 0.08, 1320), 300); }
  gate(closing: boolean): void { this.tone(closing ? 70 : 110, closing ? 0.6 : 1.4, "sawtooth", 0.2, closing ? 40 : 60, 500); }
  checkpoint(): void { this.tone(660, 0.25, "sine", 0.04, 990); }
}
