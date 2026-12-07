// Penjaga sprite 2D dekoratif berpatroli di balik pagar kawat luar (7A-1): tanpa tabrakan, tanpa deteksi, tanpa lampu baru.
import * as THREE from "three";
import { GUARD_TUNE, type GuardAnimKey, type GuardSpawnCfg } from "../levels/guardTune";
import { LIGHT_TUNE as LT } from "../levels/lightTune";
import { AnyaBatch } from "./AnyaBatch";
import { FenceLine } from "./FenceLine";
import { type GuardAtlasData, loadGuardAtlas } from "./GuardSprites";
import type { PatrolEnv } from "./PerimeterPatrolFX";

type GuardState = "walk" | "idle";

type GuardActor = {
  cfg: GuardSpawnCfg;
  x: number;
  z: number;
  facing: 1 | -1;
  state: GuardState;
  stridePhase: number;
  idleTimer: number;
  idleDur: number;
};

export class AmbientPatrols {
  readonly group = new THREE.Group();
  private fence: FenceLine;
  private batch: AnyaBatch;
  private atlas: GuardAtlasData | null = null;
  private guards: GuardActor[] = [];
  private disposed = false;

  constructor(scene: THREE.Scene, rimHex: string) {
    this.group.name = "ambientPatrols";
    this.fence = new FenceLine(scene);
    this.batch = new AnyaBatch(rimHex, 24);
    this.batch.material.uniforms.uEyeGlow.value = 0;
    this.batch.mesh.renderOrder = 2;
    this.batch.mesh.visible = false;
    this.group.add(this.batch.mesh);

    GUARD_TUNE.guards.forEach((cfg, idx) => {
      const x0 = cfg.xMin + (cfg.xMax - cfg.xMin) * ((cfg.phase * 0.37) % 1);
      const facing: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      const idleDur = cfg.idlePauseMinSec + Math.random() * (cfg.idlePauseMaxSec - cfg.idlePauseMinSec);
      this.guards.push({ cfg, x: x0, z: cfg.z, facing, state: "walk", stridePhase: cfg.phase, idleTimer: 0, idleDur });
    });

    scene.add(this.group);

    loadGuardAtlas().then(
      (atlas) => {
        if (this.disposed) {
          (atlas.texture.image as HTMLCanvasElement | undefined)?.getContext("2d")?.clearRect(0, 0, 1, 1);
          atlas.texture.dispose();
          return;
        }
        this.atlas = atlas;
        this.batch.setTexture(atlas.texture);
        this.batch.mesh.visible = true;
      },
      (err) => {
        if (this.disposed) return;
        console.warn("[AMBIENT] gagal memuat sprite penjaga; tidak ada penjaga baru ditampilkan:", err);
      },
    );
  }

  update(dt: number, env?: PatrolEnv): void {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));

    for (const g of this.guards) {
      if (g.state === "walk") {
        const dx = g.facing * GUARD_TUNE.walkSpeed * safeDt;
        g.x += dx;
        g.stridePhase += Math.abs(dx) / GUARD_TUNE.strideM;
        if (g.x >= g.cfg.xMax || g.x <= g.cfg.xMin) {
          g.x = Math.max(g.cfg.xMin, Math.min(g.cfg.xMax, g.x));
          g.state = "idle";
          g.idleTimer = 0;
          g.idleDur = g.cfg.idlePauseMinSec + Math.random() * (g.cfg.idlePauseMaxSec - g.cfg.idlePauseMinSec);
        }
      } else {
        g.idleTimer += safeDt;
        if (g.idleTimer >= g.idleDur) {
          g.facing = g.facing > 0 ? -1 : 1;
          g.state = "walk";
          g.idleTimer = 0;
        }
      }
    }

    if (!this.atlas) return;
    const mLen = Math.hypot(LT.moonOffset[0], LT.moonOffset[1]) || 1;
    const moonX = LT.moonOffset[0] / mLen, moonY = LT.moonOffset[1] / mLen;
    const sorted = [...this.guards].sort((a, b) => a.z - b.z);

    this.batch.setStyle(GUARD_TUNE.rimStrength, GUARD_TUNE.inkWidth, moonX, moonY, GUARD_TUNE.shadowLift, 0);
    this.batch.setFog(env?.fogColor, env?.fogDensity ?? 0, GUARD_TUNE.fogK);
    this.batch.begin();
    for (const g of sorted) {
      const key: GuardAnimKey = g.state;
      const frames = this.atlas.anims[key];
      const fCount = Math.max(1, frames.length);
      const fIdx = key === "walk"
        ? Math.floor(g.stridePhase * fCount) % fCount
        : Math.floor(g.idleTimer / GUARD_TUNE.idleFrameDur) % fCount;
      const f = frames[fIdx];
      const scaleMul = 1 + g.cfg.scaleJitter;
      const w = (f.w / this.atlas.ppm) * scaleMul;
      const h = (f.h / this.atlas.ppm) * scaleMul;
      const u0 = f.x / this.atlas.sheetW, u1 = (f.x + f.w) / this.atlas.sheetW;
      const v1 = 1 - f.y / this.atlas.sheetH, v0 = 1 - (f.y + f.h) / this.atlas.sheetH;
      const offsetX = ((g.facing > 0 ? f.w * 0.5 - f.ox : f.ox - f.w * 0.5) / this.atlas.ppm) * scaleMul;
      const dy = ((f.oy - (f.h - 1)) / this.atlas.ppm) * scaleMul;
      const dxCam = (env?.camX ?? g.x) - g.x, dzCam = (env?.camZ ?? 22) - g.z;
      const camLen = Math.hypot(dxCam, dzCam) || 1;
      const rightX = dzCam / camLen, rightZ = -dxCam / camLen;
      this.batch.putShadow(g.x, 0, Math.max(w * 1.15, 0.55), h, 0, moonX, 0.48, g.z);
      this.batch.put({
        cx: g.x + offsetX * rightX, groundY: dy, z: g.z + offsetX * rightZ,
        w, h, u0, v0, u1, v1, flipX: g.facing < 0, theta: 0, rightX, rightZ,
        ink: 1, tint: GUARD_TUNE.tints[g.cfg.tintIdx],
      });
    }
    this.batch.end();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fence.dispose();
    if (this.atlas) {
      this.atlas.texture.dispose();
      this.atlas = null;
    }
    this.batch.setTexture(null);
    this.batch.dispose();
    this.guards.length = 0;
    this.group.removeFromParent();
  }
}
