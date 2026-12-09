// Pengelola pencahayaan Level 2: lampu neon koridor redup + SpotPool tetap (maks 6).
import * as THREE from "three";
import { LIGHT_TUNE } from "../levels/lightTune";
import { halo } from "./GlowKit";
import { type SpotSpec, SpotPool, newSpec } from "./SpotPool";
import { coneGeometry, lightConeMaterial } from "./ToonKit";

const NEON_HEX = "#3D9E90";
const NEON_XS = [8, 28, 48, 68, 88, 108, 128, 144];

export class Level2Lights {
  private pool: SpotPool;
  readonly specs: SpotSpec[] = [];

  constructor(scene: THREE.Scene) {
    this.pool = new SpotPool(scene, Math.min(6, LIGHT_TUNE.maxSpotLights));

    const barGeo = new THREE.BoxGeometry(1.8, 0.07, 0.22);
    const barMat = new THREE.MeshBasicMaterial({ color: NEON_HEX });
    const cGeo = coneGeometry(2.3);
    const cMat = lightConeMaterial(NEON_HEX, 0.22);

    for (const x of NEON_XS) {
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(x, 5.38, -0.9);
      const gl = halo(NEON_HEX, 4.6, 2.2, 0.42);
      gl.position.set(x, 5.2, -0.8);
      const cone = new THREE.Mesh(cGeo, cMat);
      cone.position.set(x, 5.36, -0.85);
      cone.scale.set(1, 5.4, 1);
      scene.add(bar, gl, cone);

      const sp = newSpec(NEON_HEX, 0.75, 14);
      sp.on = true;
      sp.x = x;
      sp.intensity = 22;
      sp.angle = 0.58;
      sp.pos.set(x, 5.2, -0.6);
      sp.target.set(x, 0, 0.2);
      this.specs.push(sp);
    }
  }

  assign(playerX: number): void {
    this.pool.assign(this.specs, playerX);
  }
}
