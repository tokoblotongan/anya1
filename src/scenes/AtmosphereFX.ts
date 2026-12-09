// Atmosfer 2.5D ala INSIDE: cahaya dingin + rim biru es, bulan pembawa bayangan, berkas cahaya kabut,
// hujan miring, lampu alarm (emissive + halo, tanpa PointLight). Lapisan kedalaman ada di DepthStack.
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { CAMERA_TUNE, PROP_COLORS as C, RENDER_TUNE } from "../levels/levelConfig";
import { DRIP_TUNE } from "../levels/fxTune";
import { LIGHT_TUNE } from "../levels/lightTune";
import { DepthStack } from "./DepthStack";
import { lowTier } from "./FxKit";
import { halo } from "./GlowKit";
import { type ViewInfo, blendedLook, defaultView, segmentWeights } from "./SegmentLook";
import { MoonRig } from "./ShadowKit";
import { softRayTexture } from "./ToonKit";

/** Kedalaman z untuk faktor paralaks p pada kamera perspektif berjarak D. */
export const depthForParallax = (p: number, D = CAMERA_TUNE.distance) => D * (1 - 1 / p);

export type AtmosphereOptions = {
  depthStack?: boolean;
  softRays?: boolean;
  drips?: boolean;
  dripFallbackX?: number;
  alarmXs?: number[] | null;
};

function defaultAlarmXs(level: LevelData): number[] {
  const at = level.props.find((p) => p.interactable === "rescueDog");
  const gate = level.props.find((p) => p.interactable === "unlockGate");
  if (!at && !gate) return [];
  return [at ? at.x + 3 : 0, gate ? gate.x - 2 : 0, gate ? gate.x - 12 : 0];
}

export class AtmosphereFX {
  private rain?: THREE.LineSegments;
  private rainPos?: Float32Array;
  private beacons: THREE.Mesh[] = [];
  private halos: THREE.Sprite[] = [];
  private rays: THREE.Mesh[] = [];
  private drips?: THREE.InstancedMesh;
  private dripData: { x: number; y: number; z: number; speed: number }[] = [];
  private dripActive = 0;
  private dripFallbackX?: number;
  private dripM = new THREE.Matrix4();
  private dripQ = new THREE.Quaternion();
  private dripV = new THREE.Vector3();
  private dripS = new THREE.Vector3(1, 1, 1);
  private depth?: DepthStack;
  private moon: MoonRig;
  private fogObj: THREE.FogExp2;
  private w: number[] = [];

  constructor(private scene: THREE.Scene, private level: LevelData, opts: AtmosphereOptions = {}) {
    const pal = level.look.palette;
    const top = new THREE.Color(pal.bgFogTopHex).multiplyScalar(0.55);
    const horizon = new THREE.Color(pal.bgFogHorizonHex);
    const fogColor = top.clone().lerp(horizon, 0.55);
    scene.background = fogColor;
    this.fogObj = new THREE.FogExp2(fogColor, level.look.fogDensity);
    scene.fog = this.fogObj;

    // cahaya: langit biru, bulan dari depan-atas-kiri (pembawa bayangan di HIGH), rim biru dari belakang
    scene.add(new THREE.HemisphereLight(pal.bgFogHorizonHex, pal.fgSilhouetteHex, LIGHT_TUNE.hemiIntensity));
    this.moon = new MoonRig(scene, pal.keyLightColdHex);
    const rim = new THREE.DirectionalLight(pal.rimLightBlueHex, 1.8);
    rim.position.set(4, 7, -12);
    scene.add(rim);

    this.dripFallbackX = opts.dripFallbackX;
    if (opts.depthStack !== false) this.depth = new DepthStack(scene, level, fogColor, top);
    if (level.look.rain) this.buildRain();
    if (opts.drips ?? (level.hazards.length > 0 || opts.dripFallbackX !== undefined)) this.buildDrips();
    if (opts.softRays !== false) this.buildSoftRays();
    const xs = opts.alarmXs !== undefined ? opts.alarmXs : defaultAlarmXs(level);
    if (xs && xs.length > 0) this.buildAlarm(xs);
  }

  /** Kamera bayangan bulan mengikuti pemain. */
  follow(x: number, y: number): void {
    this.moon.follow(x, y);
  }

  /** Berkas cahaya miring menembus kabut hutan; tanpa SpotLight, hanya bidang bertekstur lembut. */
  private buildSoftRays(): void {
    const mat = new THREE.MeshBasicMaterial({
      map: softRayTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    const { minX, maxX } = this.level.bounds;
    for (let x = minX + 6; x < Math.min(maxX, 100); x += 22) { // hanya area hutan/halaman luar
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 16), mat);
      ray.position.set(x + 1.5, 7.5, -5.5);
      ray.rotation.z = -0.22;
      ray.frustumCulled = false;
      this.scene.add(ray);
      this.rays.push(ray);
    }
  }

  private buildRain(): void {
    const n = RENDER_TUNE.rainDrops;
    this.rainPos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) this.resetDrop(i, 0, 4, true);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#9DB9CE", transparent: true, opacity: 0.32, fog: false, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.renderOrder = 9;
    this.scene.add(this.rain);
  }

  private resetDrop(i: number, cx: number, cy: number, anyY: boolean): void {
    const p = this.rainPos!;
    const x = cx - 16 + Math.random() * 34;
    const y = anyY ? cy - 6 + Math.random() * 18 : cy + 12;
    const z = -8 + Math.random() * 14;
    const len = 0.35 + Math.random() * 0.35;
    p.set([x, y, z, x - RENDER_TUNE.rainSlant * len, y - len, z], i * 6);
  }

  /** Lampu alarm: bola emissive + halo biru yang berkedip. Selalu ada di scene, jadi shader tidak rekompilasi. */
  private buildAlarm(xs: number[]): void {
    for (const x of xs) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: "#123049" }));
      b.position.set(x, 4.4, -1.8);
      const h = halo(C.alarmBlue, 3.4, 3.4, 0);
      h.position.set(x, 4.4, -1.6);
      this.scene.add(b, h);
      this.beacons.push(b);
      this.halos.push(h);
    }
  }

  private buildDrips(): void {
    const n = lowTier() ? DRIP_TUNE.maxDripsLow : DRIP_TUNE.maxDrips;
    const geo = new THREE.CylinderGeometry(0.015, 0.015, DRIP_TUNE.length, 4);
    geo.translate(0, -DRIP_TUNE.length / 2, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: DRIP_TUNE.dripColor, transparent: true, opacity: DRIP_TUNE.opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.drips = new THREE.InstancedMesh(geo, mat, n);
    this.drips.frustumCulled = false;
    this.drips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.drips);
    this.dripM.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) {
      this.dripData.push({ x: 0, y: -10, z: 0, speed: 0 });
      this.drips.setMatrixAt(i, this.dripM);
    }
  }

  private updateDrips(dt: number, camX: number, dripRate: number): void {
    if (!this.drips) return;
    const hz = this.level.hazards[0];
    if (!hz && this.dripFallbackX === undefined) return;
    this.dripActive += (dripRate - this.dripActive) * Math.min(1, dt * 2);
    const hx0 = hz ? hz.x + 0.5 : this.dripFallbackX!;
    const hw = hz ? Math.max(0.2, hz.w - 1.0) : 1.2;
    const nearDitch = Math.abs(camX - (hx0 + hw / 2)) <= DRIP_TUNE.spawnRadius * 5;
    const n = this.drips.count;
    for (let i = 0; i < n; i++) {
      const d = this.dripData[i]!;
      if (d.y > -10) {
        d.y -= d.speed * dt;
        if (d.y < -5) d.y = -10;
      } else if (nearDitch && this.dripActive > 0.1 && Math.random() < 0.05 * this.dripActive) {
        d.x = hx0 + Math.random() * hw;
        d.y = 2.5 + Math.random() * 3;
        d.z = -2 + Math.random() * 4;
        d.speed = DRIP_TUNE.fallSpeed * (0.8 + Math.random() * 0.4);
      }
      if (d.y > -10) this.dripM.compose(this.dripV.set(d.x, d.y, d.z), this.dripQ, this.dripS);
      else this.dripM.makeScale(0, 0, 0);
      this.drips.setMatrixAt(i, this.dripM);
    }
    this.drips.instanceMatrix.needsUpdate = true;
  }

  /** view opsional (dari Level1Scene); tanpanya lapisan memakai perkiraan dari camX. */
  update(dt: number, camX: number, camY: number, time: number, alarm: boolean, view?: ViewInfo): void {
    const v = view ?? defaultView(camX, camY - 2, time);
    const w = segmentWeights(this.level, v.playerX, this.w);
    const look = blendedLook(this.level, w);
    this.fogObj.density = look.fog;
    this.depth?.update(v, w);
    this.updateDrips(dt, camX, look.drip);
    this.rays.forEach((r, i) => (r.rotation.z = -0.22 + Math.sin(time * 0.18 + i * 1.7) * 0.03));
    if (this.rain && this.rainPos) {
      const p = this.rainPos;
      const act = Math.max(1, Math.floor((p.length / 6) * Math.min(1, look.rain)));
      this.rain.geometry.setDrawRange(0, act * 2);
      const vy = RENDER_TUNE.rainSpeed * dt;
      for (let i = 0; i < act; i++) {
        const o = i * 6;
        p[o + 1] -= vy; p[o + 4] -= vy;
        p[o] -= vy * RENDER_TUNE.rainSlant; p[o + 3] -= vy * RENDER_TUNE.rainSlant;
        if (p[o + 4] < camY - 7 || Math.abs(p[o] - camX) > 18) this.resetDrop(i, camX, camY, p[o + 4] >= camY - 7);
      }
      (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    for (let i = 0; i < this.halos.length; i++) {
      const on = alarm && Math.sin(time * 9 + i) > 0;
      this.halos[i].material.opacity = alarm ? (on ? 0.95 : 0.12) : 0;
      (this.beacons[i].material as THREE.MeshBasicMaterial).color.set(on ? "#7CC8FF" : "#123049");
    }
  }
}
