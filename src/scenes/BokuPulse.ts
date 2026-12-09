// Halo denyut kalung Boku: mesh aditif kecil (bukan lampu) mengikuti ResonancePulse dan posisi kalung.
import * as THREE from "three";
import { BOKU_TUNE, LV2_COLORS } from "../levels/level2Tune";
import { rgba } from "./GlowKit";
import type { ResonancePulse } from "./ResonancePulse";
import { radialTexture } from "./ToonKit";

export class BokuPulse {
  private anchor = new THREE.Object3D();
  private mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private tex: THREE.Texture;
  private worldPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, dogRoot: THREE.Object3D) {
    this.anchor.position.set(...BOKU_TUNE.collarLocalPos);
    dogRoot.add(this.anchor);
    this.tex = radialTexture(rgba(LV2_COLORS.pulseHex, 0.95));
    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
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

  update(pulse: ResonancePulse): void {
    this.anchor.getWorldPosition(this.worldPos);
    this.mesh.position.copy(this.worldPos);
    const k = pulse.bright();
    if (k > 0) {
      this.mat.opacity = 0.85 * k;
      this.mesh.scale.setScalar(0.75 + 0.55 * k);
    } else {
      this.mat.opacity = 0;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
