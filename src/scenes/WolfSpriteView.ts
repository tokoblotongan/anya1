// Renderer sprite 2.5D Perspektif kawanan serigala pemburu (wolfAtlas.json + shader The Last Lantern).
import * as THREE from "three";
import { AnyaBatch } from "../../character-lab/AnyaBatch";
import type { ActiveFrameInfo } from "../../character-lab/AnyaSpriteView";
import wolfAtlasData from "../data/wolfAtlas.json";
import { WOLF_SPRITE_TUNE } from "../levels/levelConfig";

export type WolfAnimName =
  | "wolf_patrol"
  | "wolf_run"
  | "wolf_fence_front"
  | "wolf_fence_lunge"
  | "wolf_roof_leap";

export type WolfPose = {
  anim: WolfAnimName;
  x: number;
  y: number;
  z: number;
  facing: 1 | -1;
  speed: number;
  barkPulse?: number;
  leanRad?: number;
  camX?: number;
  camZ?: number;
  fogColor?: THREE.Color;
  fogDensity?: number;
  fogK?: number;
  lightDirX?: number;
  lightDirY?: number;
  flashHit?: number;
  frozen?: boolean;
};

type AtlasAnim = { sheet: string; ppm: number; dur: number; frames: readonly (readonly number[])[] };
const ANIMS = wolfAtlasData.anims as Record<WolfAnimName, AtlasAnim>;
const STRIDES = wolfAtlasData.strides as Record<string, number>;
const SHEET = wolfAtlasData.sheets.wolf;
const ATLAS_URL = "/assets/atlas/wolf.webp";
const FALLBACK_HEX = "#0A1118";

export class WolfSpriteView {
  readonly root = new THREE.Group();
  private batch: AnyaBatch;
  private atlasReady = false;
  private onTextureState?: (ready: boolean) => void;
  private stridePhase: number;
  private animTime: number;
  private rimStrength = WOLF_SPRITE_TUNE.WOLF_RIM;
  private inkWidth = WOLF_SPRITE_TUNE.WOLF_INK;
  private shadowLift = WOLF_SPRITE_TUNE.WOLF_LIFT;
  private lightDirX = -0.45;
  private spotGlow = 0;
  private fogK = 0.45;
  private nudges = new Map<string, { dx: number; dy: number }>();
  private lastAnimKey: WolfAnimName = "wolf_patrol";
  private lastFrameIdx = 0;
  private framePaused = false;
  private lockedFrame = 0;

  constructor(phaseOffset = 0, scaleMul = 1, onTextureState?: (ready: boolean) => void) {
    this.onTextureState = onTextureState;
    this.stridePhase = phaseOffset / (Math.PI * 2);
    this.animTime = phaseOffset * 0.17;
    this.batch = new AnyaBatch(WOLF_SPRITE_TUNE.rimHex);
    this.batch.material.uniforms.uEyeGlow.value = 1.0;
    this.root.scale.setScalar(scaleMul);
    this.root.add(this.batch.mesh);
    this.loadAtlas();
  }

  private loadAtlas(): void {
    if (typeof Image === "undefined") return;
    new THREE.TextureLoader().load(
      ATLAS_URL,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = false;
        tex.minFilter = tex.magFilter = THREE.LinearFilter;
        this.atlasReady = true;
        this.batch.setTexture(tex);
        this.onTextureState?.(true);
      },
      undefined,
      () => {
        this.atlasReady = false;
        this.batch.setTexture(null);
        this.onTextureState?.(false);
      },
    );
  }

  setVisualParams(rimStrength: number, inkWidth: number, lightDirX: number, shadowLift = WOLF_SPRITE_TUNE.WOLF_LIFT, spotGlow = 0): void {
    this.rimStrength = rimStrength;
    this.inkWidth = inkWidth;
    this.lightDirX = lightDirX;
    this.shadowLift = shadowLift;
    this.spotGlow = spotGlow;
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
    const count = ANIMS[this.lastAnimKey]?.frames.length ?? 1;
    this.framePaused = true;
    this.lockedFrame = (((this.lockedFrame + delta) % count) + count) % count;
  }

  getActiveFrameInfo(): ActiveFrameInfo {
    const def = ANIMS[this.lastAnimKey];
    const frames = def?.frames ?? [];
    const idx = Math.min(this.lastFrameIdx, Math.max(0, frames.length - 1));
    const f = frames[idx] ?? [0, 0, 128, 100, 64, 99];
    const n = this.nudges.get(`${this.lastAnimKey}:${idx}`) ?? { dx: 0, dy: 0 };
    const ppm = def?.ppm ?? WOLF_SPRITE_TUNE.WOLF_PPM;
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

  update(s: WolfPose, dt: number): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const def = ANIMS[s.anim];
    const fCount = def?.frames.length ?? 1;
    const strideLen = STRIDES[s.anim];
    const isMoveAnim = s.anim === "wolf_patrol" || s.anim === "wolf_run";
    const barkBoost = (s.barkPulse ?? 0) > 0 ? 1.35 : 1;

    if (!this.framePaused && !s.frozen) {
      if (isMoveAnim && strideLen && s.speed > 0.05) {
        this.stridePhase = Math.max(0, this.stridePhase + (s.speed * safeDt) / strideLen);
      } else {
        this.animTime = Math.max(0, this.animTime + safeDt * barkBoost);
      }
    }

    let w = 0.98, h = WOLF_SPRITE_TUNE.WOLF_HEIGHT_M, offsetX = 0, dy = 0;
    let u0 = 0, v0 = 0, u1 = 1, v1 = 1;
    if (this.atlasReady && def?.frames.length) {
      const rawIdx = this.framePaused
        ? this.lockedFrame
        : isMoveAnim && s.speed > 0.05
          ? Math.floor(this.stridePhase * fCount)
          : Math.floor(this.animTime / (def.dur || 0.11));
      const fIdx = Number.isFinite(rawIdx) ? ((rawIdx % fCount) + fCount) % fCount : 0;
      this.lastAnimKey = s.anim;
      this.lastFrameIdx = fIdx;
      const [fx, fy, fw, fh, rawOx, rawOy] = def.frames[fIdx];
      const n = this.nudges.get(`${s.anim}:${fIdx}`);
      const ox = rawOx + (n?.dx ?? 0);
      const oy = rawOy + (n?.dy ?? 0);
      w = fw / def.ppm;
      h = fh / def.ppm;
      u0 = fx / SHEET.w;
      u1 = (fx + fw) / SHEET.w;
      v1 = 1 - fy / SHEET.h;
      v0 = 1 - (fy + fh) / SHEET.h;
      offsetX = (s.facing > 0 ? fw * 0.5 - ox : ox - fw * 0.5) / def.ppm;
      dy = (oy - (fh - 1)) / def.ppm;
    } else {
      this.lastAnimKey = s.anim;
      this.lastFrameIdx = 0;
    }

    const dxCam = (s.camX ?? s.x) - s.x;
    const dzCam = (s.camZ ?? 20) - s.z;
    const camLen = Math.hypot(dxCam, dzCam) || 1;
    const rightX = dzCam / camLen, rightZ = -dxCam / camLen;
    const lx = s.lightDirX ?? this.lightDirX;
    const ly = s.lightDirY ?? 0.85;
    const flash = s.flashHit ?? this.spotGlow;
    const fogK = s.fogK ?? (s.z < -5 ? 0.62 : this.fogK);

    this.root.position.set(s.x, s.y, s.z);
    this.batch.mesh.renderOrder = s.z < -7.0 ? 2 : s.z < -0.5 ? 4 : 5;
    this.batch.setStyle(this.rimStrength, this.inkWidth, lx, ly, this.shadowLift, flash);
    this.batch.setFog(s.fogColor, s.fogDensity ?? 0, fogK);
    this.batch.begin();
    const shAlpha = Math.max(0.22, 0.56 - Math.max(0, s.y) * 0.35);
    this.batch.putShadow(0, -s.y, Math.max(w * 0.9, 0.85), Math.min(h, 0.95), 0, lx, shAlpha);
    this.batch.put({
      cx: offsetX * rightX, groundY: dy, z: offsetX * rightZ, w, h, u0, v0, u1, v1,
      flipX: s.facing < 0, leanRad: s.leanRad ?? 0, slopeRad: 0, rightX, rightZ,
      ink: 1, tint: this.atlasReady ? "#FFFFFF" : FALLBACK_HEX,
    });
    this.batch.end();
  }

  dispose(): void {
    const tex = this.batch.material.uniforms.uMap.value as THREE.Texture | null;
    if (this.atlasReady && tex) tex.dispose();
    this.batch.dispose();
  }
}
