// Kolam SpotLight tetap: jumlah lampu nyata konstan, jadi shader tidak rekompilasi saat sorot/senter hidup-mati.
// Tiap rig menulis SpotSpec; kolam memberi lampu nyata ke spec aktif yang paling dekat dengan pemain.
import * as THREE from "three";

export type SpotSpec = {
  on: boolean;
  x: number; // dipakai untuk prioritas jarak ke pemain
  intensity: number;
  angle: number;
  penumbra: number;
  distance: number;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  color: THREE.Color;
};

export const newSpec = (hex: string, penumbra: number, distance: number): SpotSpec => ({
  on: false, x: 0, intensity: 0, angle: 0.3, penumbra, distance,
  pos: new THREE.Vector3(), target: new THREE.Vector3(), color: new THREE.Color(hex),
});

export class SpotPool {
  private lights: THREE.SpotLight[] = [];
  private used: boolean[] = [];

  constructor(scene: THREE.Scene, n: number) {
    for (let i = 0; i < n; i++) {
      const l = new THREE.SpotLight("#ffffff", 0, 30, 0.3, 0.5, 1.0);
      l.castShadow = false; // sorot tidak memberi bayangan
      scene.add(l, l.target);
      this.lights.push(l);
    }
  }

  assign(specs: SpotSpec[], px: number): void {
    if (this.used.length !== specs.length) this.used = new Array<boolean>(specs.length).fill(false);
    else this.used.fill(false);
    for (const l of this.lights) {
      let best = -1, bd = Infinity;
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i]!;
        if (!s.on || this.used[i]) continue;
        const d = Math.abs(s.x - px);
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) { l.intensity = 0; continue; }
      this.used[best] = true;
      const s = specs[best]!;
      l.color.copy(s.color);
      l.intensity = s.intensity;
      l.angle = s.angle;
      l.penumbra = s.penumbra;
      l.distance = s.distance;
      l.position.copy(s.pos);
      l.target.position.copy(s.target);
    }
  }
}
