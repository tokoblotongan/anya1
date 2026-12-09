// Tampilan visual pemindai resonansi Level 2: pita vertikal translucent aditif + kolam cahaya lantai (tanpa lampu).
import * as THREE from "three";
import { LV2_COLORS as C, SCANNER_TUNE as T } from "../levels/level2Tune";
import { rgba } from "./GlowKit";
import type { ResonancePulse } from "./ResonancePulse";
import type { ScannerRuntime } from "./ResonanceScanner";
import { radialTexture } from "./ToonKit";

type BandMesh = {
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  pool: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
};

export class ScannerView {
  private group = new THREE.Group();
  private bands: BandMesh[] = [];
  private beamGeo: THREE.PlaneGeometry;
  private poolTex: THREE.Texture;

  constructor(scene: THREE.Scene, scanners: readonly ScannerRuntime[]) {
    this.beamGeo = new THREE.PlaneGeometry(1, T.beamHeightM);
    this.poolTex = radialTexture(rgba("#FFFFFF", 0.9));
    for (const s of scanners) {
      const width = s.halfWidthM * 2;
      const beamMat = new THREE.MeshBasicMaterial({
        color: C.scannerBeamHex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        opacity: T.beamBaseAlpha,
        fog: false,
      });
      const beam = new THREE.Mesh(this.beamGeo, beamMat);
      beam.scale.set(width, 1, 1);
      beam.position.set(s.x, T.beamHeightM / 2, T.beamZ);
      beam.renderOrder = 3;

      const poolMat = new THREE.MeshBasicMaterial({
        map: this.poolTex,
        color: C.scannerBeamHex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: T.poolBaseAlpha,
        fog: false,
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(width, T.poolLengthM), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(s.x, T.poolY, T.beamZ);
      pool.renderOrder = 3;

      this.group.add(beam, pool);
      this.bands.push({ beam, beamMat, pool, poolMat });
    }
    scene.add(this.group);
  }

  update(scanners: readonly ScannerRuntime[], pulse: ResonancePulse, alertTimeSec: number): void {
    const bright = pulse.bright();
    const blinkOn = alertTimeSec >= 0 && Math.floor(alertTimeSec * T.alertBlinkHz) % 2 === 0;
    for (let i = 0; i < scanners.length; i++) {
      const s = scanners[i]!;
      const b = this.bands[i];
      if (!b) continue;
      b.beam.position.x = s.x;
      b.pool.position.x = s.x;
      if (s.triggered) {
        b.beamMat.color.set(blinkOn ? C.scannerAlertHex : C.scannerBeamHex);
        b.poolMat.color.set(blinkOn ? C.scannerAlertHex : C.scannerBeamHex);
        b.beamMat.opacity = blinkOn ? T.beamBaseAlpha + T.beamPulseBoost : T.beamBaseAlpha * 0.5;
        b.poolMat.opacity = blinkOn ? T.poolBaseAlpha : T.poolBaseAlpha * 0.4;
      } else {
        b.beamMat.color.set(C.scannerBeamHex);
        b.poolMat.color.set(C.scannerBeamHex);
        b.beamMat.opacity = T.beamBaseAlpha + bright * T.beamPulseBoost;
        b.poolMat.opacity = T.poolBaseAlpha + bright * T.beamPulseBoost;
      }
    }
  }

  dispose(): void {
    for (const b of this.bands) {
      b.pool.geometry.dispose();
      b.poolMat.dispose();
      b.beamMat.dispose();
    }
    this.bands.length = 0;
    this.beamGeo.dispose();
    this.poolTex.dispose();
    this.group.removeFromParent();
  }
}
