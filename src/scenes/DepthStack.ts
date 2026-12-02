// Tumpukan kedalaman lingkungan, dari depan ke belakang:
// L0 bingkai depan | L1 depan-main | L2 bidang main (z=0, tidak diubah) | L3 belakang-main
// L4 hutan 5 lapis | L5 siluet industri jauh | L6 langit + cahaya pucat, plus sheet kabut di antaranya.
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { CAMERA_TUNE, DEPTH_TUNE as T, FRAME_TUNE as F } from "../levels/levelConfig";
import { DepthFar } from "./DepthFar";
import { DepthNear } from "./DepthNear";
import { rng } from "./FoliageGeo";
import { ForegroundFrames } from "./ForegroundFrames";
import { ForestLayers } from "./ForestLayers";
import type { ViewInfo } from "./SegmentLook";
import { radialTexture } from "./ToonKit";

const D = CAMERA_TUNE.distance;
const par = (z: number) => D / (D - z); // faktor paralaks kamera perspektif untuk kedalaman z
const L = (id: string, name: string, zNear: number, zFar: number) =>
  ({ id, name, zNear, zFar, parallaxNear: par(zNear), parallaxFar: par(zFar) });

/** Daftar layer eksplisit (z dalam meter; paralaks turunan dari jarak kamera). */
export const DEPTH_LAYERS = [
  L("L0", "bingkai depan", 4, 6),
  L("L1", "depan-main", 0.5, 2),
  L("L2", "bidang main", 0, 0),
  L("L3", "belakang-main", -1, -6),
  L("L4", "hutan 5 lapis", -3.5, -42.5),
  L("L5", "siluet industri jauh", -14, -35),
  L("L6", "langit + cahaya pucat", -52, -90),
];

const MIST_SPAN = 70;

export class DepthStack {
  private frames: ForegroundFrames;
  private forest: ForestLayers;
  private far: DepthFar;
  private near: DepthNear;
  private mist: { m: THREE.Mesh; off: number; speed: number }[] = [];

  constructor(scene: THREE.Scene, level: LevelData, fog: THREE.Color, top: THREE.Color) {
    this.far = new DepthFar(scene, level, fog, top);
    this.forest = new ForestLayers(scene, fog);
    this.near = new DepthNear(scene, level, fog);
    const pal = level.look.palette;
    const fg = new THREE.Color(pal.fgSilhouetteHex).lerp(new THREE.Color(pal.bgFogHorizonHex), F.tintFog);
    const fgLayer = level.look.layers.find((l) => l.role === "fg_silhouette");
    const zBase = fgLayer ? D * (1 - 1 / fgLayer.parallax) : F.zNear;
    this.frames = new ForegroundFrames(scene, level, "#" + fg.getHexString(), zBase);
    this.buildMist(scene, level.look.rain);
  }

  /** Sheet kabut tipis di antara layer + satu pita kabut rendah di garis tanah jauh. */
  private buildMist(scene: THREE.Scene, rain: boolean): void {
    const tex = radialTexture("rgba(150,185,212,0.55)", "rgba(150,185,212,0)");
    const r = rng(23);
    const add = (z: number, w: number, h: number, y: number, opacity: number, speed: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, fog: false }),
      );
      m.position.set(0, y, z);
      m.frustumCulled = false;
      scene.add(m);
      this.mist.push({ m, off: r() * MIST_SPAN, speed });
    };
    T.mistZ.forEach((z, i) => {
      const s = (D - z) / D; // lebar mengikuti perspektif agar tetap menutup layar
      add(z, (22 + r() * 12) * s, (3.2 + r() * 3) * s, 0.5 + r() * 2.8, (rain ? 0.08 : 0.12) + 0.012 * i + r() * 0.08, 0.25 + r() * 0.5);
    });
    add(-17, 120, 3, 0.9, 0.2, 0.12);
  }

  update(v: ViewInfo, w: number[]): void {
    this.far.update(v.camX);
    this.forest.update(v.camX);
    this.near.update(v.playerX);
    this.frames.update(v, w);
    for (const f of this.mist) {
      const t = (((f.off + v.time * f.speed) % MIST_SPAN) + MIST_SPAN) % MIST_SPAN;
      f.m.position.x = v.camX + t - MIST_SPAN / 2;
    }
  }
}
