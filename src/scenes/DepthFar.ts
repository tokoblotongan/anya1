// L5 (siluet industri jauh, z −14…−35, hanya segmen non-hutan) dan L6 (langit gradien + cahaya pucat).
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { DEPTH_TUNE as T } from "../levels/levelConfig";
import { rng } from "./FoliageGeo";
import { InstPool, xf } from "./InstPool";
import { segFrame } from "./SegmentLook";
import { radialTexture } from "./ToonKit";

const BASE = "#18293A";

export class DepthFar {
  private sky: THREE.Mesh;
  private glow: THREE.Mesh;

  constructor(scene: THREE.Scene, private level: LevelData, fog: THREE.Color, top: THREE.Color) {
    // Langit tidak di-tone-map: fog dan scene.background juga tidak, jadi horizon langit = warna kabut.
    this.sky = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 160),
      new THREE.ShaderMaterial({
        uniforms: { uTop: { value: top }, uHor: { value: fog } },
        vertexShader: "varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uHor; varying float vY;
          void main(){
            float t = smoothstep(-10.0, 45.0, vY);
            gl_FragColor = vec4(mix(uHor, uTop, t), 1.0);
            #include <colorspace_fragment>
          }`,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    this.sky.position.set(90, 20, -90);
    scene.add(this.sky);
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 70),
      new THREE.MeshBasicMaterial({ map: radialTexture("rgba(125,170,200,0.5)"), transparent: true, opacity: 0.6, depthWrite: false, fog: false }),
    );
    this.glow.position.set(0, 11, -52);
    this.glow.frustumCulled = false;
    scene.add(this.glow);
    this.buildIndustry(scene, fog);
  }

  private buildIndustry(scene: THREE.Scene, fog: THREE.Color): void {
    const lv = this.level, r = rng(11);
    const first = lv.segments.findIndex((_, i) => segFrame(lv, i) !== "forest");
    const x0 = (first < 0 ? 0 : lv.segments[first]!.x0) - 6, x1 = lv.bounds.maxX + 24;
    const mat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const box = new InstPool(new THREE.BoxGeometry(1, 1, 1), mat, 420);
    const cyl = new InstPool(new THREE.CylinderGeometry(1, 1, 1, 14), mat, 60);
    const cone = new InstPool(new THREE.CylinderGeometry(0.08, 1, 1, 14), mat, 60);
    const taper = new InstPool(new THREE.CylinderGeometry(0.62, 1, 1, 10), mat, 40);
    const col = (z: number) => new THREE.Color(BASE).lerp(fog, Math.min(0.85, T.fogMixL5 + 0.35 * ((-z - 14) / 21)));
    const bar = (ax: number, ay: number, bx: number, by: number, z: number, th: number, c: THREE.Color) =>
      box.add(xf((ax + bx) / 2, (ay + by) / 2, z, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), th, th), c);

    for (let x = x0; x < x1; x += 8 + r() * 12) {
      const z = -14 - r() * 21, c = col(z), k = r();
      if (k < 0.3) { // silo + tutup kerucut
        const rr = 2 + r() * 2, h = 9 + r() * 6;
        cyl.add(xf(x, h / 2, z, 0, rr, h, rr), c);
        cone.add(xf(x, h + 0.9, z, 0, rr * 1.02, 1.8, rr * 1.02), c);
      } else if (k < 0.5) { // cerobong
        const h = 18 + r() * 8;
        taper.add(xf(x, h / 2, z, 0, 0.8, h, 0.8), c);
      } else if (k < 0.8) { // bangunan + ventilasi atap
        const w = 8 + r() * 8, h = 5 + r() * 6;
        box.add(xf(x, h / 2, z, 0, w, h, 6), c);
        box.add(xf(x + (r() - 0.5) * w * 0.5, h + 0.5, z, 0, 1.6, 1, 2), c);
      } else { // menara kisi: dua kaki miring ke dalam, ikatan silang tiap tingkat
        const H = 20 + r() * 8, w0 = 2.2, w1 = 0.5, n = 5;
        const wy = (y: number) => w0 + (w1 - w0) * (y / H);
        bar(x - w0, 0, x - w1, H, z, 0.25, c);
        bar(x + w0, 0, x + w1, H, z, 0.25, c);
        for (let i = 0; i < n; i++) {
          const ya = (H * i) / n, yb = (H * (i + 1)) / n;
          bar(x - wy(ya), ya, x + wy(ya), ya, z, 0.14, c);
          bar(x - wy(ya), ya, x + wy(yb), yb, z, 0.12, c);
          bar(x + wy(ya), ya, x - wy(yb), yb, z, 0.12, c);
        }
        box.add(xf(x, H + 0.3, z, 0, 2 * w1 + 1, 0.6, 1.4), c);
      }
    }
    // tiang listrik + kabel melengkung (z −14,5 = tepi depan L5)
    const pz = -14.5, pc = col(pz), wire: number[] = [];
    let prev: THREE.Vector3 | null = null;
    for (let x = x0 + 8; x < x1; x += 14) {
      box.add(xf(x, 4.5, pz, 0, 0.18, 9, 0.18), pc);
      box.add(xf(x, 8.4, pz, 0, 1.6, 0.1, 0.1), pc);
      const t = new THREE.Vector3(x, 8.4, pz);
      if (prev) {
        for (let i = 0; i < 8; i++) {
          const a = prev.clone().lerp(t, i / 8), b = prev.clone().lerp(t, (i + 1) / 8);
          a.y -= Math.sin((Math.PI * i) / 8) * 0.9;
          b.y -= Math.sin((Math.PI * (i + 1)) / 8) * 0.9;
          wire.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
      prev = t;
    }
    for (const p of [box, cyl, cone, taper]) { p.finish(); scene.add(p.mesh); }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
    scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: pc })));
  }

  update(camX: number): void {
    this.sky.position.x = camX;
    this.glow.position.x = camX;
  }
}
