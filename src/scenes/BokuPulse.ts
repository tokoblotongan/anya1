// Halo denyut kalung Boku: mesh aditif kecil (bukan lampu) yang berkedip tiap pulseIntervalSec mengikuti posisi kalung.
import * as THREE from "three";
import { BOKU_TUNE, LV2_COLORS } from "../levels/level2Tune";
import { rgba } from "./GlowKit";
import { radialTexture } from "./ToonKit";

export class BokuPulse {
  private anchor = new THREE.Object3D();
  private mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private worldPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, dogRoot: THREE.Object3D) {
    this.anchor.position.set(...BOKU_TUNE.collarLocalPos);
    dogRoot.add(this.anchor);
    this.mat = new THREE.MeshBasicMaterial({
      map: radialTexture(rgba(LV2_COLORS.pulseHex, 0.95)),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      fog: false,
    });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BOKU_TUNE.pulseHaloSizeM, BOKU_TUNE.pulseHaloSizeM),
      this.mat,
    );
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(timeSec: number): void {
    this.anchor.getWorldPosition(this.worldPos);
    this.mesh.position.copy(this.worldPos);
    const phase = timeSec % BOKU_TUNE.pulseIntervalSec;
    if (phase < BOKU_TUNE.pulseDurationSec) {
      const k = Math.sin((Math.PI * phase) / BOKU_TUNE.pulseDurationSec);
      this.mat.opacity = 0.85 * k;
      const sc = 0.75 + 0.55 * k;
      this.mesh.scale.setScalar(sc);
    } else {
      this.mat.opacity = 0;
    }
  }
}
