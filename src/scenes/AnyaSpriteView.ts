// Implementasi ActorView 2D Sprite untuk Anya (pakai anyaAtlas.json + fallback kotak #8C3632 0.44m x 1.36m).
import * as THREE from "three";
import atlasData from "../data/anyaAtlas.json";
import { AnyaBatch } from "./AnyaBatch";
import type { ActorPose, ActorView } from "./ProxyActors";

export type LabAnimName = "idle" | "walk" | "run" | "crouch" | "crawl" | "jump" | "slide" | "push" | "climb";
type AnimIntent = LabAnimName | "fall" | "land";
type LocoAnim = "idle" | "walk" | "run";

export type ActiveFrameInfo = {
  animKey: string; frameIdx: number; frameCount: number;
  rawOx: number; rawOy: number; ox: number; oy: number; dx: number; dy: number;
  fw: number; fh: number; heightM: number; stride: number | null; paused: boolean;
};

/* Format frame anyaAtlas.json: [x, y, w, h, pivotX, pivotY] (piksel pada anya.webp; pivot lokal frame dengan telapak di pivotY).
 * Untuk memperbarui atlas: klik "Salin" di Character Lab, lalu tempel hasil JSON ke field "anims" di src/data/anyaAtlas.json. */
type AtlasFrame = readonly number[];
type AtlasAnim = { sheet: string; ppm: number; dur: number; frames: AtlasFrame[] };

const BASE_W = 0.44, BASE_H = 1.36, UV_MARGIN_PX = 2, FALLBACK_HEX = "#8C3632", DEG = Math.PI / 180;
const CROUCH_STEP = 0.05, LOCO_HOLD_SEC = 0.12, BREATH_PERIOD = 2.4, LAND_SQUASH_SEC = 0.08;
const ATLAS_URL = `${import.meta.env?.BASE_URL ?? "/"}assets/atlas/anya.webp`;
const ANIMS = atlasData.anims as Record<string, AtlasAnim>;
const STRIDES = atlasData.strides as Record<string, number>;
const SHEET = atlasData.sheets.anya;
const FALLBACK_CHAIN: Record<AnimIntent, string[]> = {
  slide: ["anya_slide", "anya_crouch", "anya_idle"],
  fall: ["anya_fall", "anya_jump", "anya_idle"],
  land: ["anya_land", "anya_idle"],
  jump: ["anya_jump", "anya_idle"],
  push: ["anya_push", "anya_walk", "anya_idle"],
  climb: ["anya_climb", "anya_jump", "anya_idle"],
  run: ["anya_run", "anya_walk", "anya_idle"],
  walk: ["anya_walk", "anya_idle"],
  crouch: ["anya_crouch", "anya_idle"],
  crawl: ["anya_crawl", "anya_crouch", "anya_idle"],
  idle: ["anya_idle"],
};

export class AnyaSpriteView implements ActorView {
  readonly root = new THREE.Group();
  private batch: AnyaBatch;
  private atlasReady = false; private loadedTex: THREE.Texture | null = null;
  private disposed = false; private crawlWarned = false; private ratioWarned = new Set<string>();
  private onTextureState?: (ready: boolean) => void;
  private stridePhase = 0; private idleTime = 0; private crouchTime = 0; private standUpTime = 0;
  private landTimer = 0; private jumpTime = 0; private curTheta = 0; private thetaInit = false;
  private wasGrounded = true; private wasCrouch = false; private wasLoco = true;
  private locoAnim: LocoAnim = "idle"; private locoHold = LOCO_HOLD_SEC;
  private rimStrength = 0.25; private inkWidth = 0.85; private lightDirX = 0.75;
  private shadowLift = 3.25; private spotGlow = 0; private fogK = 0.35;
  private nudges = new Map<string, { dx: number; dy: number }>();
  private lastAnimKey = "anya_idle"; private lastFrameIdx = 0;
  private framePaused = false; private lockedFrame = 0;

  constructor(
    onTextureState?: (ready: boolean) => void,
    style?: { rimHex?: string; rim?: number; ink?: number; lift?: number; fogK?: number },
  ) {
    this.onTextureState = onTextureState;
    if (style?.rim !== undefined) this.rimStrength = style.rim;
    if (style?.ink !== undefined) this.inkWidth = style.ink;
    if (style?.lift !== undefined) this.shadowLift = style.lift;
    if (style?.fogK !== undefined) this.fogK = style.fogK;
    this.batch = new AnyaBatch(style?.rimHex ?? "#5E88B5");
    this.batch.material.uniforms.uEyeGlow.value = 0; // jaket merah Anya jangan memicu filter mata merah
    this.root.add(this.batch.mesh);
    this.loadAtlas();
  }

  private loadAtlas(): void {
    if (typeof Image === "undefined") return;
    new THREE.TextureLoader().load(
      ATLAS_URL,
      (tex) => {
        if (this.disposed) { tex.dispose(); return; }
        tex.premultiplyAlpha = true;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.colorSpace = THREE.NoColorSpace;
        tex.needsUpdate = true;
        this.loadedTex = tex;
        this.atlasReady = true;
        this.batch.setTexture(tex);
        this.onTextureState?.(true);
      },
      undefined,
      () => {
        if (this.disposed) return;
        this.atlasReady = false;
        this.batch.setTexture(null);
        this.onTextureState?.(false);
      },
    );
  }

  setVisualParams(rimStrength: number, inkWidth: number, lightDirX: number, shadowLift = 3.35, spotGlow = 0): void {
    this.rimStrength = rimStrength; this.inkWidth = inkWidth;
    this.lightDirX = lightDirX; this.shadowLift = shadowLift; this.spotGlow = spotGlow;
  }

  nudgeCurrentFrame(dxPx: number, dyPx: number): void {
    const key = `${this.lastAnimKey}:${this.lastFrameIdx}`;
    const cur = this.nudges.get(key) ?? { dx: 0, dy: 0 };
    this.nudges.set(key, { dx: cur.dx + dxPx, dy: cur.dy + dyPx });
  }

  resetNudges(all = false): void {
    if (all) this.nudges.clear();
    else this.nudges.delete(`${this.lastAnimKey}:${this.lastFrameIdx}`);
  }

  setFramePaused(paused: boolean): void {
    this.framePaused = paused;
    this.lockedFrame = this.lastFrameIdx;
  }

  stepFrame(delta: number): void {
    const count = Math.max(1, ANIMS[this.lastAnimKey]?.frames?.length ?? 1);
    this.framePaused = true;
    this.lockedFrame = (((this.lockedFrame + delta) % count) + count) % count;
  }

  getActiveFrameInfo(): ActiveFrameInfo {
    const def = ANIMS[this.lastAnimKey];
    const frames = def?.frames ?? [];
    const idx = Math.min(this.lastFrameIdx, Math.max(0, frames.length - 1));
    const f = frames[idx] ?? [0, 0, Math.round(BASE_W * 128), Math.round(BASE_H * 128), 28, 173];
    const n = this.nudges.get(`${this.lastAnimKey}:${idx}`) ?? { dx: 0, dy: 0 };
    const ppm = def?.ppm ?? 128;
    return {
      animKey: this.lastAnimKey, frameIdx: idx, frameCount: frames.length || 1,
      rawOx: f[4], rawOy: f[5], ox: f[4] + n.dx, oy: f[5] + n.dy, dx: n.dx, dy: n.dy,
      fw: f[2], fh: f[3], heightM: Math.max(0, f[5] + n.dy + 1) / ppm,
      stride: STRIDES[this.lastAnimKey] ?? null, paused: this.framePaused,
    };
  }

  exportPatchedAnims(): Record<string, AtlasAnim> {
    const out: Record<string, AtlasAnim> = {};
    for (const [k, def] of Object.entries(ANIMS)) {
      out[k] = {
        ...def,
        frames: def.frames.map((f, i) => {
          const n = this.nudges.get(`${k}:${i}`);
          return n ? [f[0], f[1], f[2], f[3], f[4] + n.dx, f[5] + n.dy] : [...f];
        }),
      };
    }
    return out;
  }

  private resolveAnim(intent: AnimIntent): { key: string; def: AtlasAnim | undefined } {
    for (const k of FALLBACK_CHAIN[intent]) {
      if (ANIMS[k]?.frames?.length) return { key: k, def: ANIMS[k] };
    }
    const first = Object.entries(ANIMS).find(([, d]) => d?.frames?.length);
    return first ? { key: first[0], def: first[1] } : { key: `anya_${intent}`, def: undefined };
  }

  private detectIntent(s: ActorPose, dt: number): AnimIntent {
    const speed = Math.abs(s.vx);
    const rawLoco: LocoAnim = speed >= 3.2 ? "run" : speed > 0.15 ? "walk" : "idle";
    if (!this.wasGrounded && s.grounded && !s.climbing) this.landTimer = LAND_SQUASH_SEC;
    else this.landTimer = Math.max(0, this.landTimer - dt);
    this.wasGrounded = s.grounded;

    if (s.climbing) { this.wasLoco = false; this.wasCrouch = false; this.standUpTime = 0; return "climb"; }
    if (s.pushing) { this.wasLoco = false; this.wasCrouch = false; this.standUpTime = 0; return "push"; }
    if (!s.grounded) { this.wasLoco = false; this.wasCrouch = false; this.standUpTime = 0; return (s.vy ?? 0) > 0.2 ? "jump" : "fall"; }
    if (s.sliding) { this.wasLoco = false; this.wasCrouch = false; this.standUpTime = 0; return "slide"; }
    if (s.pose === "crawl") { this.wasLoco = false; this.wasCrouch = false; this.standUpTime = 0; return "crawl"; }
    if (s.pose === "crouch") { this.wasLoco = false; this.wasCrouch = true; this.standUpTime = 0; return "crouch"; }

    if (this.wasCrouch) { this.wasCrouch = false; this.standUpTime = CROUCH_STEP * 2; }
    else this.standUpTime = Math.max(0, this.standUpTime - dt);
    if (this.standUpTime > 0) { this.wasLoco = false; return "crouch"; }

    if (!this.wasLoco) { this.locoAnim = rawLoco; this.locoHold = 0; }
    else {
      this.locoHold += dt;
      if (rawLoco !== this.locoAnim && this.locoHold >= LOCO_HOLD_SEC) { this.locoAnim = rawLoco; this.locoHold = 0; }
    }
    this.wasLoco = true;
    return this.landTimer > 0 && ANIMS.anya_land?.frames?.length ? "land" : this.locoAnim;
  }

  update(s: ActorPose, dt: number): void {
    if (this.disposed) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const intent = this.detectIntent(s, safeDt);
    const { key: animKey, def } = this.resolveAnim(intent);
    const speed = Math.abs(s.vx);
    const strideLen = STRIDES[animKey] ?? (intent === "push" ? 0.85 : 1.05);
    const fCount = def?.frames?.length ?? 1;

    if (!this.framePaused && !s.frozen) {
      this.crouchTime = intent === "crouch" && this.standUpTime <= 0 ? this.crouchTime + safeDt : 0;
      this.jumpTime = intent === "jump" ? this.jumpTime + safeDt : 0;
      if (speed > 0.08 && s.grounded && !s.sliding && this.standUpTime <= 0) this.stridePhase += (speed * safeDt) / strideLen;
      else if (intent === "climb") this.stridePhase += safeDt / ((def?.dur || 0.14) * Math.max(1, fCount));
      else this.idleTime += safeDt;
    }

    const cycle = this.stridePhase * Math.PI * 2;
    const slopeRad = Math.atan(s.groundSlope ?? 0);
    const moving = !this.framePaused && !s.sliding && this.standUpTime <= 0 && speed > 0.1;
    const lean = moving ? s.facing : 0;
    const rawTheta = intent === "slide" ? slopeRad : intent === "crawl" ? slopeRad * 0.75
      : intent === "crouch" ? slopeRad * 0.55 : intent === "run" ? slopeRad * 0.45 - lean * 0.07
      : intent === "walk" ? slopeRad * 0.45 - lean * 0.025 : intent === "push" ? slopeRad * 0.4 - lean * 0.07
      : intent === "idle" ? slopeRad * 0.35 : intent === "land" ? slopeRad * 0.4
      : intent === "jump" ? -s.facing * 0.05 : 0;
    const maxDeg = intent === "slide" ? 25 : intent === "crawl" || intent === "crouch" ? 12 : 8;
    const targetTheta = Math.max(-maxDeg * DEG, Math.min(maxDeg * DEG, rawTheta));
    if (!this.thetaInit) { this.curTheta = targetTheta; this.thetaInit = true; }
    else if (!s.frozen && safeDt > 0) this.curTheta += (targetTheta - this.curTheta) * (1 - Math.exp(-12 * safeDt));

    let w = BASE_W, h = BASE_H, bodyW = BASE_W, bodyH = BASE_H, dy = 0, offsetX = 0;
    let u0 = 0, v0 = 0, u1 = 1, v1 = 1;

    if (this.atlasReady && def?.frames?.length) {
      const crouchInIdx = this.crouchTime < CROUCH_STEP ? 0 : this.crouchTime < CROUCH_STEP * 2 ? Math.min(1, fCount - 1) : fCount - 1;
      const crouchOutIdx = this.standUpTime > CROUCH_STEP ? Math.max(0, fCount - 2) : 0;
      const useTime = intent === "idle" || intent === "fall" || intent === "land" || (intent !== "climb" && speed <= 0.08);
      const rawIdx = this.framePaused ? this.lockedFrame
        : intent === "jump" ? (this.jumpTime < (def.dur || 0.12) ? 0 : Math.min(1, fCount - 1))
        : intent === "slide" ? fCount - 1
        : intent === "crouch" ? (this.standUpTime > 0 ? crouchOutIdx : crouchInIdx)
        : Math.floor(useTime ? this.idleTime / (def.dur || 0.22) : this.stridePhase * fCount);
      const fIdx = Number.isFinite(rawIdx) ? ((rawIdx % fCount) + fCount) % fCount : 0;
      this.lastAnimKey = animKey; this.lastFrameIdx = fIdx;
      const [fx, fy, fw, fh, rawOx, rawOy] = def.frames[fIdx];
      const n = this.nudges.get(`${animKey}:${fIdx}`);
      const ox = rawOx + (n?.dx ?? 0), oy = rawOy + (n?.dy ?? 0), m = UV_MARGIN_PX;
      bodyW = fw / def.ppm; bodyH = fh / def.ppm;
      const uniScale = !this.framePaused && !s.frozen && intent === "idle"
        ? 1 + 0.006 * Math.sin(this.idleTime * ((Math.PI * 2) / BREATH_PERIOD)) : 1;
      w = ((fw + m * 2) / def.ppm) * uniScale; h = ((fh + m * 2) / def.ppm) * uniScale;
      u0 = (fx - m) / SHEET.w; u1 = (fx + fw + m) / SHEET.w;
      v1 = 1 - (fy - m) / SHEET.h; v0 = 1 - (fy + fh + m) / SHEET.h;
      offsetX = ((s.facing > 0 ? fw * 0.5 - ox : ox - fw * 0.5) / def.ppm) * uniScale;
      dy = ((oy - (fh - 1) - m) / def.ppm) * uniScale;
      let bobY = 0;
      if (moving) {
        if (intent === "walk" || intent === "run") bobY = Math.abs(Math.sin(cycle)) * (intent === "run" ? 0.04 : 0.016);
        else if (intent === "crawl") bobY = Math.abs(Math.sin(cycle)) * 0.01;
      }
      dy += bobY;
      if (import.meta.env?.DEV) {
        const ratioErr = Math.abs((w * (fh + m * 2)) / (h * (fw + m * 2)) - 1);
        if (ratioErr > 0.01 && !this.ratioWarned.has(`${animKey}:${fIdx}`)) {
          this.ratioWarned.add(`${animKey}:${fIdx}`);
          console.warn(`[ANYA] rasio kotak ${animKey}[${fIdx}] menyimpang ${(ratioErr * 100).toFixed(2)}% dari frame asli`);
        }
        if (intent === "crawl" && !this.crawlWarned && (oy + 1) / def.ppm + bobY > 0.62) {
          this.crawlWarned = true;
          console.warn(`[ANYA] tinggi crawl (${((oy + 1) / def.ppm + bobY).toFixed(3)} m) melebihi celah pagar 0.62 m`);
        }
      }
    } else {
      this.lastAnimKey = animKey; this.lastFrameIdx = 0;
      if (intent === "walk") dy = Math.abs(Math.sin(cycle)) * 0.03;
      else if (intent === "run") { dy = Math.abs(Math.sin(cycle)) * 0.06; w = bodyW = BASE_W * 1.06; }
      else if (intent === "crouch" || intent === "slide") { h = bodyH = 0.85; w = bodyW = 0.44; }
      else if (intent === "crawl") { w = bodyW = 0.91; h = bodyH = 0.59; }
      else if (intent === "push") { h = bodyH = BASE_H * 0.9; w = bodyW = 0.5; }
      else if (intent === "climb") dy = Math.sin(cycle) * 0.04;
    }

    const pz = s.playerZ ?? 0, lx = s.lightDirX ?? this.lightDirX, ly = s.lightDirY ?? 0.72, flash = s.flashHit ?? this.spotGlow;
    const dxCam = (s.camX ?? s.x) - s.x, dzCam = (s.camZ ?? 22) - pz, camLen = Math.hypot(dxCam, dzCam) || 1;
    const rightX = dzCam / camLen, rightZ = -dxCam / camLen;
    this.root.position.set(s.x, s.y, pz);
    this.batch.mesh.renderOrder = 5 + Math.round(pz * 2);
    this.batch.setStyle(this.rimStrength, this.inkWidth, lx, ly, this.shadowLift, flash);
    this.batch.setFog(s.fogColor, s.fogDensity ?? 0, s.fogK ?? this.fogK);
    this.batch.begin();
    const groundY = (s.groundY ?? (s.grounded ? s.y : 0)) - s.y;
    const shAlpha = s.grounded ? 0.62 : Math.max(0.18, 0.55 - Math.max(0, -groundY) * 0.3);
    this.batch.putShadow(0, groundY, Math.max(bodyW, BASE_W), bodyH, slopeRad, lx, shAlpha);
    this.batch.put({
      cx: offsetX * rightX, groundY: dy, z: offsetX * rightZ, w, h, u0, v0, u1, v1,
      flipX: s.facing < 0, theta: this.curTheta, rightX, rightZ, ink: 1, tint: this.atlasReady ? "#FFFFFF" : FALLBACK_HEX,
    });
    this.batch.end();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.atlasReady = false;
    this.loadedTex?.dispose(); this.loadedTex = null;
    this.batch.setTexture(null); this.batch.dispose();
  }
}
