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

  update(eye: { x: number; y: number }, dir: 1 | -1, alert: number): void {
    const a = (this.def.vision.aimDownDeg * Math.PI) / 180;
    this.d.set(Math.cos(a) * dir, -Math.sin(a), 0);
    this.o.set(eye.x, eye.y - 0.45, 0.5);
    this.cone.position.copy(this.o);
    this.cone.quaternion.setFromUnitVectors(DOWN, this.d);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uK.value = 0.32 + alert * 0.4;
    this.spec.x = eye.x;
    this.spec.pos.copy(this.o);
    this.spec.target.copy(this.o).addScaledVector(this.d, 5);
  }
}
