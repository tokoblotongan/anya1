// Rig cahaya sorot menara (kerucut volumetrik + bercak tanah) dan senter penjaga.
// Cahaya nyata TIDAK dimiliki rig: rig menulis SpotSpec, SpotPool yang memberi SpotLight (jumlah tetap).
import * as THREE from "three";
import type { LevelSearchlight, LevelSentry } from "../levels/LevelSchema";
import { rgba } from "./GlowKit";
import { type SpotSpec, newSpec } from "./SpotPool";
import { coneGeometry, lightConeMaterial, radialTexture } from "./ToonKit";

const DOWN = new THREE.Vector3(0, -1, 0);

export class SearchlightRig {
  readonly group = new THREE.Group();
  readonly spec: SpotSpec;
  private cone: THREE.Mesh;
  private spot: THREE.Mesh;
  private lamp: THREE.Mesh;
  private on: number;
  private tgt = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(private def: LevelSearchlight, private head: THREE.Vector3, colorHex: string) {
    this.on = def.enabled ? 1 : 0; // sorot yang mati di JSON tidak berkedip hidup di frame pertama
    this.spec = newSpec(colorHex, 0.55, 34);
    this.spec.pos.copy(head);
    this.cone = new THREE.Mesh(coneGeometry(def.spotRadius), lightConeMaterial(colorHex, 0.5));
    this.cone.position.copy(head);
    this.cone.frustumCulled = false;
    this.spot = new THREE.Mesh(
      new THREE.PlaneGeometry(def.spotRadius * 2.6, def.spotRadius * 4),
      new THREE.MeshBasicMaterial({ map: radialTexture(rgba(colorHex, 0.55)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.spot.rotation.x = -Math.PI / 2;
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: colorHex }));
    this.lamp.position.copy(head);
    this.group.visible = this.on > 0.02;
    this.group.add(this.cone, this.spot, this.lamp);
  }

  update(spotX: number, enabled: boolean, dt: number): void {
    this.on += ((enabled ? 1 : 0) - this.on) * Math.min(1, dt * 6);
    this.group.visible = this.on > 0.02;
    this.tgt.set(spotX, this.def.aim.groundY, 0.2);
    this.dir.subVectors(this.tgt, this.head);
    const len = this.dir.length();
    this.cone.quaternion.setFromUnitVectors(DOWN, this.dir.normalize());
    this.cone.scale.set(1, len, 1);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uK.value = 0.5 * this.on;
    this.spot.position.set(spotX, this.def.aim.groundY + 0.02, 0.4);
    (this.spot.material as THREE.MeshBasicMaterial).opacity = this.on;
    const s = this.spec;
    s.on = this.on > 0.02;
    s.x = spotX;
    s.target.copy(this.tgt);
    s.intensity = 60 * this.on;
    s.angle = Math.atan(this.def.spotRadius / len) * 1.15;
  }
}

/** Senter penjaga: kerucut sesuai vision (range, fov, aimDown) mengikuti arah patroli. */
export class FlashlightRig {
  readonly group = new THREE.Group();
  readonly spec: SpotSpec;
  private cone: THREE.Mesh;
  private o = new THREE.Vector3();
  private d = new THREE.Vector3();

  constructor(private def: LevelSentry, colorHex: string) {
    const half = ((def.vision.fovDeg / 2) * Math.PI) / 180;
    const r = def.vision.rangeM * Math.tan(half);
    this.cone = new THREE.Mesh(coneGeometry(r), lightConeMaterial(colorHex, 0.32));
    this.cone.scale.set(1, def.vision.rangeM, 1);
    this.cone.frustumCulled = false;
    this.spec = newSpec(colorHex, 0.4, def.vision.rangeM * 1.6);
    this.spec.angle = half;
    this.spec.intensity = 40;
    this.spec.on = def.enabled;
    this.group.add(this.cone);
  }

  update(eye: { x: number; y: number }, dir: 1 | -1, alert: number, torchPos?: { x: number; y: number; z?: number }): void {
    const a = (this.def.vision.aimDownDeg * Math.PI) / 180;
    this.d.set(Math.cos(a) * dir, -Math.sin(a), 0);
    if (torchPos) this.o.set(torchPos.x, torchPos.y, torchPos.z ?? -0.25);
    else this.o.set(eye.x, eye.y - 0.45, 0.5);
    this.cone.position.copy(this.o);
    this.cone.quaternion.setFromUnitVectors(DOWN, this.d);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uK.value = 0.32 + alert * 0.4;
    this.spec.x = this.o.x;
    this.spec.pos.copy(this.o);
    this.spec.target.copy(this.o).addScaledVector(this.d, 5);
  }
}

const _lightOut = { flashHit: 0, lightDirX: -0.45, lightDirY: 0.89 };
const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
  return t * t * (3 - 2 * t);
};

export function anyaLightSample<S extends { def: LevelSentry; x: number; dir: 1 | -1 }>(
  px: number, py: number, poseH: number, hidden: boolean, lit: number,
  sentries: readonly S[],
  searchlights: readonly LevelSearchlight[], lightOn: Record<string, boolean>,
  lampHeads: ReadonlyMap<string, THREE.Vector3>, time: number,
  searchX: (l: LevelSearchlight, t: number) => number,
  eyeFn: (s: S) => { x: number; y: number },
  moonOffset: readonly [number, number, number],
): typeof _lightOut {
  const mLen = Math.hypot(moonOffset[0], moonOffset[1]) || 1;
  let lx = moonOffset[0] / mLen, ly = moonOffset[1] / mLen;
  let best = 0, bx = lx, by = ly;
  const cy = py + poseH * 0.5;
  for (const s of sentries) {
    if (!s.def.enabled) continue;
    const eye = eyeFn(s), oy = eye.y - 0.45;
    const dx = px - eye.x, dy = cy - oy, dist = Math.hypot(dx, dy, 0.5);
    if (dist < 0.05 || dist > s.def.vision.rangeM * 1.15) continue;
    const a = (s.def.vision.aimDownDeg * Math.PI) / 180;
    const dot = (dx * Math.cos(a) * s.dir - dy * Math.sin(a)) / dist;
    const half = (s.def.vision.fovDeg * 0.5 * Math.PI) / 180;
    const hit = (1 - smooth01(half * 0.65, half * 1.35, Math.acos(Math.max(-1, Math.min(1, dot)))))
      * (1 - smooth01(s.def.vision.rangeM * 0.55, s.def.vision.rangeM * 1.15, dist)) * (hidden ? 0.15 : 1);
    if (hit > best) { best = hit; bx = eye.x - px; by = oy - cy; }
  }
  for (const l of searchlights) {
    if (!lightOn[l.id] || py > l.aim.groundY + 3.0) continue;
    const hit = Math.exp(-Math.pow((px - searchX(l, time)) / Math.max(0.5, l.spotRadius * 0.95), 2)) * (hidden ? 0.2 : 1);
    const head = lampHeads.get(l.id);
    if (hit > best && head) { best = hit; bx = head.x - px; by = head.y - cy; }
  }
  if (best > 0.01) {
    const bLen = Math.hypot(bx, by) || 1, k = Math.min(0.85, best);
    lx = lx * (1 - k) + (bx / bLen) * k; ly = ly * (1 - k) + (by / bLen) * k;
    const nLen = Math.hypot(lx, ly) || 1;
    lx /= nLen; ly /= nLen;
  }
  _lightOut.flashHit = Math.min(1, Math.max(lit * 0.85, best));
  _lightOut.lightDirX = lx; _lightOut.lightDirY = ly;
  return _lightOut;
}

