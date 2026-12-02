// Atmosfer 2.5D ala INSIDE: cahaya dingin + rim biru es, berkas cahaya kabut, hujan miring, kilat alarm.
// Lapisan kedalaman (bingkai depan, hutan, siluet industri, langit, kabut) ada di DepthStack.
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { CAMERA_TUNE, PROP_COLORS as C, RENDER_TUNE } from "../levels/levelConfig";
import { DepthStack } from "./DepthStack";
import { type ViewInfo, blendedLook, defaultView, segmentWeights } from "./SegmentLook";
import { softRayTexture } from "./ToonKit";

/** Kedalaman z untuk faktor paralaks p pada kamera perspektif berjarak D. */
export const depthForParallax = (p: number, D = CAMERA_TUNE.distance) => D * (1 - 1 / p);

export class AtmosphereFX {
  private rain?: THREE.LineSegments;
  private rainPos?: Float32Array;
  private alarmLights: THREE.PointLight[] = [];
  private beacons: THREE.Mesh[] = [];
  private rays: THREE.Mesh[] = [];
  private depth: DepthStack;
  private fogObj: THREE.FogExp2;
  private w: number[] = [];

  constructor(private scene: THREE.Scene, private level: LevelData) {
    const pal = level.look.palette;
    const top = new THREE.Color(pal.bgFogTopHex).multiplyScalar(0.55);
    const horizon = new THREE.Color(pal.bgFogHorizonHex);
    const fogColor = top.clone().lerp(horizon, 0.55);
    scene.background = fogColor;
    this.fogObj = new THREE.FogExp2(fogColor, level.look.fogDensity);
    scene.fog = this.fogObj;

    // cahaya: langit biru, kunci dingin dari depan-atas, rim biru dari belakang
    scene.add(new THREE.HemisphereLight(pal.bgFogHorizonHex, pal.fgSilhouetteHex, 1.1));
    const key = new THREE.DirectionalLight(pal.keyLightColdHex, 0.55);
    key.position.set(-6, 12, 10);
    const rim = new THREE.DirectionalLight(pal.rimLightBlueHex, 1.8);
    rim.position.set(4, 7, -12);
    scene.add(key, rim);

    this.depth = new DepthStack(scene, level, fogColor, top);
    if (level.look.rain) this.buildRain();
    this.buildSoftRays();
    this.buildAlarm();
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

  private buildAlarm(): void {
    const at = this.level.props.find((p) => p.interactable === "rescueDog");
    const gate = this.level.props.find((p) => p.interactable === "unlockGate");
    for (const x of [at ? at.x + 3 : 0, gate ? gate.x - 2 : 0, gate ? gate.x - 12 : 0]) {
      const l = new THREE.PointLight(C.alarmBlue, 0, 14, 1.4);
      l.position.set(x, 4.2, 0.8);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: "#123049" }));
      b.position.set(x, 4.4, -1.8);
      this.scene.add(l, b);
      this.alarmLights.push(l);
      this.beacons.push(b);
    }
  }

  /** view opsional (dari Level1Scene); tanpanya lapisan memakai perkiraan dari camX. */
  update(dt: number, camX: number, camY: number, time: number, alarm: boolean, view?: ViewInfo): void {
    const v = view ?? defaultView(camX, camY - 2, time);
    const w = segmentWeights(this.level, v.playerX, this.w);
    const look = blendedLook(this.level, w);
    this.fogObj.density = look.fog;
    this.depth.update(v, w);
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
    const on = alarm && Math.sin(time * 9) > 0;
    this.alarmLights.forEach((l, i) => (l.intensity = alarm ? (Math.sin(time * 9 + i) > 0 ? 18 : 2) : 0));
    for (const b of this.beacons) (b.material as THREE.MeshBasicMaterial).color.set(on ? "#7CC8FF" : "#123049");
  }
}
