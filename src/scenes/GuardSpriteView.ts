// Tampilan 2.5D sprite penjaga (idle/walk/alert + flip X + sinkron ujung senter) pengganti proksi 3D.
import * as THREE from "three";
import { GUARD_TUNE, type GuardAnimKey, SENTRY_SPRITE_TUNE as ST } from "../levels/guardTune";
import { LIGHT_TUNE as LT } from "../levels/lightTune";
import { createGuardChromaMaterial, createGuardPlaneGeo, type GuardChromaMaterial } from "./GuardChromaMaterial";
import { acquireGuardSrgbAtlas, type GuardAtlasData } from "./GuardSprites";

export type GuardPoseInput = {
  x: number;
  y: number;
  z?: number;
  dir: 1 | -1;
  wait: number;
  lit: number;
  alertActive?: boolean;
  fogColor?: THREE.Color;
  fogDensity?: number;
  fogK?: number;
};

export class GuardSpriteView {
  readonly root = new THREE.Group();
  private mesh: THREE.Mesh;
  private geo: THREE.BufferGeometry;
  private mat: GuardChromaMaterial;
  private atlas: GuardAtlasData | null = null;
  private disposed = false;
  private animTime = 0;
  private lastState: GuardAnimKey = "walk";
  private curDir: 1 | -1 = 1;
  private curX = 0;
  private curY = 0;
  private curZ = 0;
  private scaleRatio: number;

  constructor(
    rimHex: string,
    private heightM: number = ST.standHeightM,
    private defaultFogK: number = ST.fogK,
    phaseOffset = 0,
  ) {
    this.scaleRatio = heightM / ST.standHeightM;
    this.animTime = phaseOffset;
    this.geo = createGuardPlaneGeo();
    this.mat = createGuardChromaMaterial(rimHex, defaultFogK);
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.root.add(this.mesh);

    acquireGuardSrgbAtlas().then(
      (atlas) => {
        if (this.disposed) {
          atlas.texture.dispose();
          return;
        }
        this.atlas = atlas;
        this.mat.uniforms.uMap.value = atlas.texture;
        (this.mat.uniforms.uTexSize.value as THREE.Vector2).set(atlas.sheetW, atlas.sheetH);
        this.mesh.visible = true;
      },
      (err) => {
        if (!this.disposed) console.warn("[GUARD] gagal memuat atlas sprite penjaga:", err);
      },
    );
  }

  getTorchWorldPos(out: THREE.Vector3): THREE.Vector3 {
    const off = ST.torchOffsets[this.lastState];
    return out.set(
      this.curX + this.curDir * off.dx * this.scaleRatio,
      this.curY + off.y * this.scaleRatio,
      this.curZ + off.z,
    );
  }

  update(s: GuardPoseInput, dt: number): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
    this.curX = s.x;
    this.curY = s.y;
    this.curZ = s.z ?? 0;
    this.curDir = s.dir;
    this.root.position.set(this.curX, this.curY, this.curZ);

    const nextState: GuardAnimKey = (s.lit > ST.alertLitThreshold || s.alertActive)
      ? "alert"
      : (s.wait > 0 ? "idle" : "walk");
    if (nextState !== this.lastState) {
      this.lastState = nextState;
      this.animTime = 0;
    } else {
      this.animTime += safeDt;
    }

    const mLen = Math.hypot(LT.moonOffset[0], LT.moonOffset[1]) || 1;
    const lx = LT.moonOffset[0] / mLen, ly = LT.moonOffset[1] / mLen;
    const alertLevel = Math.max(s.lit, s.alertActive ? 0.8 : 0);
    this.mat.userData.setEnv(s.fogColor, s.fogDensity ?? 0, s.fogK ?? this.defaultFogK, lx, ly, alertLevel);

    if (!this.atlas) return;
    const frames = this.atlas.anims[nextState];
    const count = Math.max(1, frames.length);
    const fps = nextState === "alert" ? ST.alertFps : nextState === "idle" ? ST.idleFps : ST.walkFps;
    const fIdx = Math.floor(this.animTime * fps) % count;
    const f = frames[fIdx];

    const mPerPx = this.heightM / GUARD_TUNE.atlasTargetPx;
    const worldW = f.w * mPerPx;
    const worldH = f.h * mPerPx;
    const offsetX = (s.dir > 0 ? f.w * 0.5 - f.ox : f.ox - f.w * 0.5) * mPerPx;
    const dy = (f.oy - (f.h - 1)) * mPerPx;

    this.mesh.scale.set(worldW, worldH, 1);
    this.mesh.position.set(offsetX, dy, 0);
    this.mat.userData.setFrame(f.x, f.y, f.w, f.h, this.atlas.sheetW, this.atlas.sheetH, s.dir < 0);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.atlas?.texture.dispose();
    this.atlas = null;
    this.mat.uniforms.uMap.value = null;
    this.geo.dispose();
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
