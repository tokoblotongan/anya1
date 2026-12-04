// Suara sintetis WebAudio (tanpa file): hujan, gonggongan tertahan, anjing penjaga jauh, alarm, langkah, gerbang.
export class AudioFX {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private rainGain!: GainNode;
  private alarmOsc: OscillatorNode | null = null;
  private barkCooldown = 3;

  /** Harus dipanggil dari gesture pengguna (kebijakan autoplay browser). */
  start(): void {
    if (this.ctx) return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    // hujan: noise cokelat → lowpass + highpass
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      d[i] = last * 3 + w * 0.08;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.35;
    src.connect(lp).connect(this.rainGain).connect(this.master);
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

  /** Gonggong kecil; muffled = terdengar dari balik dinding besi. */
  bark(muffled: boolean, vol = 0.25): void {
    const m = muffled ? 700 : 4000;
    this.tone(620, 0.12, "sawtooth", vol, 380, m);
    setTimeout(() => this.tone(560, 0.1, "sawtooth", vol * 0.8, 340, m), 170);
  }

  /** Gonggongan berat anjing penjaga besar di balik pagar perimeter (nada lebih rendah & agresif). */
  guardDogBark(vol = 0.26): void {
    this.tone(240, 0.15, "sawtooth", vol, 145, 1300);
    this.tone(160, 0.16, "triangle", vol * 0.75, 110, 900);
    setTimeout(() => {
      this.tone(220, 0.14, "sawtooth", vol * 0.9, 135, 1300);
    }, 190);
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

  step(soft: boolean): void { this.tone(soft ? 140 : 190, 0.06, "triangle", soft ? 0.03 : 0.06, 90, 900); }
  caught(): void { this.tone(220, 0.9, "sawtooth", 0.18, 55, 900); }
  splash(): void { this.tone(300, 0.5, "triangle", 0.2, 60, 1400); }
  rescue(): void { this.bark(false, 0.3); setTimeout(() => this.tone(880, 0.5, "sine", 0.08, 1320), 300); }
  gate(closing: boolean): void { this.tone(closing ? 70 : 110, closing ? 0.6 : 1.4, "sawtooth", 0.2, closing ? 40 : 60, 500); }
  checkpoint(): void { this.tone(660, 0.25, "sine", 0.04, 990); }
}
