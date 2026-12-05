// Implementasi ActorView 2D Sprite untuk Anya (pakai anyaAtlas.json + fallback kotak #8C3632 0.44m x 1.36m).
import * as THREE from "three";
import atlasData from "../src/data/anyaAtlas.json";
import type { ActorPose, ActorView } from "../src/scenes/ProxyActors";
import { AnyaBatch } from "./AnyaBatch";

export type LabAnimName = "idle" | "walk" | "run" | "crouch" | "crawl" | "jump" | "push" | "climb";

export type ActiveFrameInfo = {
  animKey: string; frameIdx: number; frameCount: number;
  rawOx: number; rawOy: number; ox: number; oy: number; dx: number; dy: number;
  fw: number; fh: number; heightM: number; stride: number | null; paused: boolean;
};

type AtlasFrame = readonly number[];
type AtlasAnim = { sheet: string; ppm: number; dur: number; frames: AtlasFrame[] };

const BASE_W = 0.44;
const BASE_H = 1.36;
const FALLBACK_HEX = "#8C3632";
const ATLAS_URL = "/assets/atlas/anya.webp";
const ANIMS = atlasData.anims as Record<string, AtlasAnim>;
const STRIDES = atlasData.strides as Record<string, number>;
const SHEET = atlasData.sheets.anya;

export class AnyaSpriteView implements ActorView {
  readonly root = new THREE.Group();
  private batch: AnyaBatch;
  private atlasReady = false;
  private onTextureState?: (ready: boolean) => void;
  private stridePhase = 0;
  private idleTime = 0;
  private crouchTime = 0;
  private rimStrength = 0.25;
  private inkWidth = 0.85;
  private lightDirX = 0.75;
  private shadowLift = 3.25;
  private spotGlow = 0;
  private fogK = 0.35;
  private nudges = new Map<string, { dx: number; dy: number }>();
  private lastAnimKey = "anya_idle";
  private lastFrameIdx = 0;
  private framePaused = false;
  private lockedFrame = 0;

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
        this.atlasReady = true; this.batch.setTexture(tex); this.onTextureState?.(true);
      },
      undefined,
      () => { this.atlasReady = false; this.batch.setTexture(null); this.onTextureState?.(false); },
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
    const count = ANIMS[this.lastAnimKey]?.frames.length ?? 1;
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

  private detectAnim(s: ActorPose): LabAnimName {
    if (s.climbing) return "climb";
    if (s.pushing) return "push";
    if (!s.grounded) return "jump";
    if (s.sliding) return "crouch";
    if (s.pose === "crawl") return "crawl";
    if (s.pose === "crouch") return "crouch";
    if (Math.abs(s.vx) >= 3.2) return "run";
    if (Math.abs(s.vx) > 0.15) return "walk";
    return "idle";
  }

  update(s: ActorPose, dt: number): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const anim = this.detectAnim(s);
    const animKey = `anya_${anim}`;
    const speed = Math.abs(s.vx);
    const strideLen = STRIDES[animKey] ?? (anim === "push" ? 0.85 : 1.05);
    const def = ANIMS[animKey];
    const fCount = def?.frames.length ?? 1;
    if (!this.framePaused && !s.frozen) {
      this.crouchTime = anim === "crouch" ? this.crouchTime + safeDt : 0;
      if (speed > 0.08 && s.grounded && !s.sliding) this.stridePhase = Math.max(0, this.stridePhase + (speed * safeDt) / strideLen);
      else if (anim === "climb") this.stridePhase = Math.max(0, this.stridePhase + safeDt / ((def?.dur || 0.14) * Math.max(1, fCount)));
      else this.idleTime = Math.max(0, this.idleTime + safeDt);
    }

    const cycle = this.stridePhase * Math.PI * 2;
    const slopeRad = Math.atan(s.groundSlope ?? 0);
    let w = BASE_W, h = BASE_H, dy = 0, offsetX = 0;
    let leanRad = s.sliding ? slopeRad * 0.85 - s.facing * 0.14 : slopeRad * 0.45;
    let u0 = 0, v0 = 0, u1 = 1, v1 = 1;

    if (this.atlasReady && def?.frames.length) {
      const crouchIdx = this.crouchTime < 0.1 ? 0 : 1 + (Math.floor(this.crouchTime / (def.dur || 0.16)) % Math.max(1, fCount - 1));
      const useTime = anim === "idle" || anim === "jump" || (anim !== "climb" && speed <= 0.08);
      const rawIdx = this.framePaused ? this.lockedFrame
        : anim === "crouch" && fCount > 1 ? crouchIdx
        : Math.floor(useTime ? this.idleTime / (def.dur || 0.22) : this.stridePhase * fCount);
      const fIdx = Number.isFinite(rawIdx) ? ((rawIdx % fCount) + fCount) % fCount : 0;
      this.lastAnimKey = animKey;
      this.lastFrameIdx = fIdx;
      const [fx, fy, fw, fh, rawOx, rawOy] = def.frames[fIdx];
      const n = this.nudges.get(`${animKey}:${fIdx}`);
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
      if (!this.framePaused && !s.frozen && (anim === "idle" || anim === "crouch") && !s.sliding) {
        h += ((Math.sin(this.idleTime * 2.3) * 0.5 + 0.5) * 1.3) / def.ppm;
      } else if (!this.framePaused && !s.sliding && speed > 0.1) {
        if (anim === "walk" || anim === "run") {
          dy += Math.abs(Math.sin(cycle)) * (anim === "run" ? 0.04 : 0.016);
          leanRad += s.facing * (anim === "run" ? 0.09 : 0.03);
        } else if (anim === "crawl") dy += Math.abs(Math.sin(cycle)) * 0.01;
        else if (anim === "push") leanRad += s.facing * 0.08;
      }
    } else {
      this.lastAnimKey = animKey;
      this.lastFrameIdx = 0;
      if (anim === "walk") { dy = Math.abs(Math.sin(cycle)) * 0.03; leanRad += s.facing * 0.07; }
      else if (anim === "run") { dy = Math.abs(Math.sin(cycle)) * 0.06; leanRad += s.facing * 0.2; w = BASE_W * 1.06; }
      else if (anim === "crouch") { h = 0.85; w = 0.44; }
      else if (anim === "crawl") { w = 0.91; h = 0.59; }
      else if (anim === "push") { h = BASE_H * 0.9; w = 0.5; leanRad += s.facing * 0.3; }
      else if (anim === "climb") { dy = Math.sin(cycle) * 0.04; }
    }

    const pz = s.playerZ ?? 0;
    const lx = s.lightDirX ?? this.lightDirX;
    const ly = s.lightDirY ?? 0.72;
    const flash = s.flashHit ?? this.spotGlow;
    const dxCam = (s.camX ?? s.x) - s.x, dzCam = (s.camZ ?? 22) - pz;
    const camLen = Math.hypot(dxCam, dzCam) || 1;
    const rightX = dzCam / camLen, rightZ = -dxCam / camLen;

    this.root.position.set(s.x, s.y, pz);
    this.batch.mesh.renderOrder = 5 + Math.round(pz * 2);
    this.batch.setStyle(this.rimStrength, this.inkWidth, lx, ly, this.shadowLift, flash);
    this.batch.setFog(s.fogColor, s.fogDensity ?? 0, s.fogK ?? this.fogK);
    this.batch.begin();
    const groundY = (s.groundY ?? (s.grounded ? s.y : 0)) - s.y;
    const airH = Math.max(0, -groundY);
    const shAlpha = s.grounded ? 0.62 : Math.max(0.18, 0.55 - airH * 0.3);
    this.batch.putShadow(0, groundY, Math.max(w, BASE_W), h, slopeRad, lx, shAlpha);
    this.batch.put({
      cx: offsetX * rightX, groundY: dy, z: offsetX * rightZ, w, h, u0, v0, u1, v1,
      flipX: s.facing < 0, leanRad, slopeRad, rightX, rightZ, ink: 1, tint: this.atlasReady ? "#FFFFFF" : FALLBACK_HEX,
    });
    this.batch.end();
  }
  dispose(): void {
    const tex = this.batch.material.uniforms.uMap.value as THREE.Texture | null;
    if (this.atlasReady && tex) tex.dispose();
    this.batch.dispose();
  }
}
