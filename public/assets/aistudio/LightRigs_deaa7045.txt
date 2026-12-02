// Rig cahaya dinamis: lampu sorot menara (kerucut volumetrik + bercak tanah + SpotLight)
// dan senter penjaga. Semua mengikuti hasil Detection agar visual = logika.
import * as THREE from "three";
import type { LevelSearchlight, LevelSentry } from "../levels/LevelSchema";
import { coneGeometry, lightConeMaterial, radialTexture } from "./ToonKit";

const DOWN = new THREE.Vector3(0, -1, 0);

export class SearchlightRig {
  readonly group = new THREE.Group();
  private cone: THREE.Mesh;
  private spot: THREE.Mesh;
  private light: THREE.SpotLight;
  private lamp: THREE.Mesh;
  private on = 1;

  constructor(private def: LevelSearchlight, private head: THREE.Vector3, colorHex: string) {
    this.cone = new THREE.Mesh(coneGeometry(def.spotRadius), lightConeMaterial(colorHex, 0.5));
    this.cone.position.copy(head);
    this.cone.frustumCulled = false;
    this.spot = new THREE.Mesh(
      new THREE.PlaneGeometry(def.spotRadius * 2.6, def.spotRadius * 4),
      new THREE.MeshBasicMaterial({ map: radialTexture("rgba(203,234,248,0.55)"), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.spot.rotation.x = -Math.PI / 2;
    this.light = new THREE.SpotLight(colorHex, 60, 34, 0.32, 0.55, 1.0);
    this.light.position.copy(head);
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: colorHex }));
    this.lamp.position.copy(head);
    this.group.add(this.cone, this.spot, this.light, this.light.target, this.lamp);
  }

  update(spotX: number, enabled: boolean, dt: number): void {
    this.on += ((enabled ? 1 : 0) - this.on) * Math.min(1, dt * 6);
    this.group.visible = this.on > 0.02;
    const target = new THREE.Vector3(spotX, this.def.aim.groundY, 0.2);
    const dir = target.clone().sub(this.head);
    const len = dir.length();
    this.cone.quaternion.setFromUnitVectors(DOWN, dir.normalize());
    this.cone.scale.set(1, len, 1);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uK.value = 0.5 * this.on;
    this.spot.position.set(spotX, this.def.aim.groundY + 0.02, 0.4);
    (this.spot.material as THREE.MeshBasicMaterial).opacity = this.on;
    this.light.target.position.copy(target);
    this.light.intensity = 60 * this.on;
    this.light.angle = Math.atan(this.def.spotRadius / len) * 1.15;
  }
}

/** Senter penjaga: kerucut sesuai vision (range, fov, aimDown) mengikuti arah patroli. */
export class FlashlightRig {
  readonly group = new THREE.Group();
  private cone: THREE.Mesh;
  private light: THREE.SpotLight;

  constructor(private def: LevelSentry, colorHex: string) {
    const r = def.vision.rangeM * Math.tan(((def.vision.fovDeg / 2) * Math.PI) / 180);
    this.cone = new THREE.Mesh(coneGeometry(r), lightConeMaterial(colorHex, 0.32));
    this.cone.scale.set(1, def.vision.rangeM, 1);
    this.cone.frustumCulled = false;
    this.light = new THREE.SpotLight(colorHex, 40, def.vision.rangeM * 1.6, ((def.vision.fovDeg / 2) * Math.PI) / 180, 0.4, 1.0);
    this.group.add(this.cone, this.light, this.light.target);
  }

  update(eye: { x: number; y: number }, dir: 1 | -1, alert: number): void {
    const a = (this.def.vision.aimDownDeg * Math.PI) / 180;
    const d = new THREE.Vector3(Math.cos(a) * dir, -Math.sin(a), 0);
    const origin = new THREE.Vector3(eye.x, eye.y - 0.45, 0.5);
    this.cone.position.copy(origin);
    this.cone.quaternion.setFromUnitVectors(DOWN, d);
    (this.cone.material as THREE.ShaderMaterial).uniforms.uK.value = 0.32 + alert * 0.4;
    this.light.position.copy(origin);
    this.light.target.position.copy(origin.clone().addScaledVector(d, 5));
  }
}
