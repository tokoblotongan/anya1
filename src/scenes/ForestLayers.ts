// Hutan 2D berlapis (L4): tiap lapis = satu bidang bertekstur kanvas yang "terpaku" di dunia.
// Bidang mengikuti kamera dan teksturnya digeser, jadi paralaks muncul alami dari perspektif.
// Rasio ubin = rasio kanvas (1024:576), jadi lapis terjauh tidak meregang.
import * as THREE from "three";
import { CAMERA_TUNE } from "../levels/levelConfig";
import { SPECS, VIEW_H, paintLayer } from "./ForestPaint";

const VIEW_W = 30; // lebar bidang (meter tampak)

export class ForestLayers {
  private layers: { mesh: THREE.Mesh; tex: THREE.CanvasTexture; tileWorld: number }[] = [];

  constructor(scene: THREE.Scene, fog: THREE.Color) {
    const D = CAMERA_TUNE.distance;
    for (const spec of SPECS) {
      const s = 1 / spec.p; // skala jarak: ukuran dunia = ukuran tampak × s
      const tex = new THREE.CanvasTexture(paintLayer(spec));
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.set(VIEW_W / spec.tileM, 1);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(VIEW_W * s, VIEW_H * s),
        new THREE.MeshBasicMaterial({
          map: tex, color: new THREE.Color(spec.hex).lerp(fog, spec.fogMix), // makin jauh makin pucat
          transparent: true, depthWrite: false, alphaTest: 0.02,
        }),
      );
      mesh.position.set(0, -0.5 + (VIEW_H * s) / 2, -D * (s - 1)); // dasar batang sedikit di bawah tanah
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.layers.push({ mesh, tex, tileWorld: spec.tileM * s });
    }
  }

  update(camX: number): void {
    for (const l of this.layers) {
      l.mesh.position.x = camX;
      l.tex.offset.x = camX / l.tileWorld; // tekstur tetap diam di dunia
    }
  }
}
