// Tanah basah: goresan pantulan vertikal (quad aditif yang bergoyang halus), wadah genangan, dan riak sesekali.
// Tiga draw call: genangan, goresan, riak (semua InstancedMesh).
import * as THREE from "three";
import { REFLECT_TUNE as T } from "../levels/fxTune";
import type { LevelData, LevelSearchlight } from "../levels/LevelSchema";
import { LIGHT_COLORS } from "../levels/lightTune";
import { searchlightSpotX } from "./Detection";
import { lowTier, puddleTexture } from "./FxKit";
import { collectReflections, type PuddleSpot } from "./ReflectionSources";

const INST_VS = (varyings: string, body: string) => `
  attribute vec3 aColor; attribute float aPhase; attribute float aK;
  varying vec2 vUv; varying vec3 vCol; varying float vK; varying float vPh;
  ${varyings}
  void main(){
    vUv = uv; vCol = aColor; vK = aK; vPh = aPhase; ${body}
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
  }`;

const STREAK_FS = `
  uniform float uTime;
  varying vec2 vUv; varying vec3 vCol; varying float vK; varying float vPh;
  void main(){
    float v = vUv.y;              // 1 di sumber (jauh), 0 ke arah kamera
    float away = 1.0 - v;
    float x = vUv.x - 0.5;
    float wob = sin(uTime*1.6 + vPh + away*7.0)*0.05 + sin(uTime*2.7 + vPh*1.7 + away*15.0)*0.022;
    x += wob * (0.25 + away);
    float core = exp(-x*x*150.0);
    float halo = exp(-x*x*28.0)*0.38;
    float bands = 0.72 + 0.28*sin(away*34.0 - uTime*1.3 + vPh*2.0);
    float fadeIn = 1.0 - smoothstep(0.93, 1.0, v);
    float tail = smoothstep(0.0, 0.55, v);
    float a = (core + halo) * bands * fadeIn * tail * vK;
    gl_FragColor = vec4(vCol, clamp(a, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const RIPPLE_FS = `
  uniform vec3 uColor; uniform float uK;
  varying vec2 vUv; varying vec3 vCol; varying float vK; varying float vPh;
  void main(){
    float r = length(vUv - 0.5) * 2.0;
    float t = vK;                 // kemajuan 0..1
    float ring = 1.0 - smoothstep(0.0, 0.10, abs(r - t));
    float ring2 = (1.0 - smoothstep(0.0, 0.07, abs(r - t*0.62))) * 0.5;
    float a = (ring + ring2) * (1.0-t)*(1.0-t) * uK * (1.0 - step(1.0, r)) * (1.0 - step(1.0, t));
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const flat = (): THREE.BufferGeometry => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // uv.y=1 menuju -z
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();

function place(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sz: number): void {
  M.compose(V.set(x, y, z), Q.identity(), S.set(sx, 1, sz));
  m.setMatrixAt(i, M);
}

type Dyn = { l: LevelSearchlight; i: number; on: number };
type Ripple = { age: number; life: number; on: boolean };

export class PuddleFX {
  private group = new THREE.Group();
  private streakMesh: THREE.InstancedMesh | null = null;
  private puddleMesh: THREE.InstancedMesh | null = null;
  private rippleMesh: THREE.InstancedMesh;
  private kAttr: THREE.InstancedBufferAttribute | null = null;
  private rK: THREE.InstancedBufferAttribute;
  private dyn: Dyn[] = [];
  private puddles: PuddleSpot[];
  private ripples: Ripple[] = [];
  private timer = 0.5;
  private mats: THREE.Material[] = [];

  constructor(private scene: THREE.Scene, level: LevelData) {
    const { streaks, puddles } = collectReflections(level);
    this.puddles = puddles;

    if (puddles.length) {
      const mat = new THREE.MeshBasicMaterial({
        map: puddleTexture(), transparent: true, opacity: T.puddleOpacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const pm = new THREE.InstancedMesh(flat(), mat, puddles.length);
      puddles.forEach((p, i) => place(pm, i, p.x, p.y + 0.012, p.z, p.w, p.d));
      pm.computeBoundingSphere();
      pm.renderOrder = 1;
      this.puddleMesh = pm;
      this.mats.push(mat);
      this.group.add(pm);
    }

    const lights = level.searchlights;
    const n = streaks.length + lights.length;
    if (n > 0) {
      const geo = flat();
      const col = new Float32Array(n * 3), ph = new Float32Array(n), kk = new Float32Array(n);
      const c = new THREE.Color();
      const streakMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } }, vertexShader: INST_VS("", ""), fragmentShader: STREAK_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      });
      const sm = new THREE.InstancedMesh(geo, streakMat, n);
      streaks.forEach((s, i) => {
        place(sm, i, s.x, s.y + 0.025, s.z0 + s.len / 2, s.w, s.len);
        c.set(s.color);
        col.set([c.r, c.g, c.b], i * 3);
        ph[i] = i * 1.37;
        kk[i] = s.k;
      });
      lights.forEach((l, j) => {
        const i = streaks.length + j;
        c.set(LIGHT_COLORS.beamCyan);
        col.set([c.r, c.g, c.b], i * 3);
        ph[i] = i * 2.11;
        kk[i] = 0;
        place(sm, i, l.pivot.x, l.aim.groundY + 0.025, 0.2 + T.searchLen / 2, T.searchWidth, T.searchLen);
        this.dyn.push({ l, i, on: l.enabled ? 1 : 0 });
      });
      this.kAttr = new THREE.InstancedBufferAttribute(kk, 1).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("aColor", new THREE.InstancedBufferAttribute(col, 3));
      geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(ph, 1));
      geo.setAttribute("aK", this.kAttr);
      sm.frustumCulled = false; // posisi sorot berubah tiap frame
      sm.renderOrder = 2;
      this.streakMesh = sm;
      this.mats.push(streakMat);
      this.group.add(sm);
    }

    // riak: kolam tetap; slot kosong berskala 0
    const rn = lowTier() ? T.rippleMaxLow : T.rippleMax;
    const rgeo = flat();
    this.rK = new THREE.InstancedBufferAttribute(new Float32Array(rn).fill(2), 1).setUsage(THREE.DynamicDrawUsage);
    rgeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(rn * 3), 3));
    rgeo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array(rn), 1));
    rgeo.setAttribute("aK", this.rK);
    const rippleMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(T.rippleColor) }, uK: { value: T.rippleK } },
      vertexShader: INST_VS("", ""), fragmentShader: RIPPLE_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    this.rippleMesh = new THREE.InstancedMesh(rgeo, rippleMat, rn);
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.renderOrder = 3;
    M.makeScale(0, 0, 0);
    for (let i = 0; i < rn; i++) {
      this.rippleMesh.setMatrixAt(i, M);
      this.ripples.push({ age: 0, life: 1, on: false });
    }
    this.mats.push(rippleMat);
    this.group.add(this.rippleMesh);
    this.group.name = "puddleFX";
    scene.add(this.group);
  }

  update(dt: number, time: number, camX: number, lightOn: Record<string, boolean>): void {
    if (this.streakMesh && this.kAttr) {
      (this.streakMesh.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
      if (this.dyn.length) {
        const k = 1 - Math.exp(-dt * 6);
        for (const d of this.dyn) {
          d.on += ((lightOn[d.l.id] ? 1 : 0) - d.on) * k;
          const x = searchlightSpotX(d.l, time);
          place(this.streakMesh, d.i, x, d.l.aim.groundY + 0.025, 0.2 + T.searchLen / 2, T.searchWidth, T.searchLen);
          this.kAttr.setX(d.i, T.searchK * d.on);
        }
        this.streakMesh.instanceMatrix.needsUpdate = true;
        this.kAttr.needsUpdate = true;
      }
    }
    this.updateRipples(dt, camX);
  }

  private updateRipples(dt: number, camX: number): void {
    if (!this.puddles.length) return;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = T.rippleEverySec[0] + Math.random() * (T.rippleEverySec[1] - T.rippleEverySec[0]);
      for (let a = 0; a < 4; a++) {
        const p = this.puddles[(Math.random() * this.puddles.length) | 0]!;
        if (Math.abs(p.x - camX) > T.viewRangeM) continue;
        const slot = this.ripples.findIndex((r) => !r.on);
        if (slot < 0) break;
        const ang = Math.random() * Math.PI * 2, rad = Math.sqrt(Math.random()) * 0.8;
        const dia = T.rippleDiameter * (0.7 + Math.random() * 0.6);
        place(this.rippleMesh, slot, p.x + Math.cos(ang) * rad * (p.w / 2), p.y + 0.03, p.z + Math.sin(ang) * rad * (p.d / 2), dia, dia);
        const r = this.ripples[slot]!;
        r.on = true; r.age = 0; r.life = T.rippleLifeSec * (0.8 + Math.random() * 0.4);
        break;
      }
    }
    let active = false;
    this.ripples.forEach((r, i) => {
      if (!r.on) return;
      r.age += dt;
      active = true;
      if (r.age >= r.life) {
        r.on = false;
        M.makeScale(0, 0, 0);
        this.rippleMesh.setMatrixAt(i, M);
        this.rK.setX(i, 2);
      } else this.rK.setX(i, r.age / r.life);
    });
    if (active || this.timer > T.rippleEverySec[1] - 0.05) {
      this.rippleMesh.instanceMatrix.needsUpdate = true;
      this.rK.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const o of [this.streakMesh, this.puddleMesh, this.rippleMesh]) o?.geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}
