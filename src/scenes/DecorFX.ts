// Animasi efek dekor lorong Level 2 dalam radius kamera (kabel goyang, LED, neon kedip, tetesan, riak, uap, percikan).
import * as THREE from "three";
import {
  DECOR_BUDGET as B, DECOR_COLORS as C, DECOR_FX_TUNE as F, DECOR_LIGHT_TUNE as LT,
} from "../levels/decorTune";
import type { DecorPlacement } from "./DecorLayout";
import { rgba } from "./GlowKit";
import { radialTexture } from "./ToonKit";

type CableItem = { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number };
type DripSource = { x: number; topY: number; phase: number; dropY: number; rippleT: number; rippleX: number };
type SteamSource = { x: number; baseY: number; z: number; phase: number };
type SparkSource = { x: number; y: number; z: number; phase: number };
type LedSlot = { x: number; y: number; z: number; phase: number; active: boolean; dim: number };
type NeonSlot = { x: number; y: number; z: number; w: number; phase: number; active: boolean; dim: number };

export class DecorFX {
  private cables: CableItem[] = [];
  private drips: DripSource[] = [];
  private steams: SteamSource[] = [];
  private sparks: SparkSource[] = [];
  private leds: LedSlot[] = [];
  private neons: NeonSlot[] = [];

  private dripMesh: THREE.InstancedMesh | null = null;
  private rippleMesh: THREE.InstancedMesh | null = null;
  private steamMesh: THREE.InstancedMesh | null = null;
  private sparkMesh: THREE.InstancedMesh | null = null;
  private ledMesh: THREE.InstancedMesh | null = null;
  private neonMesh: THREE.InstancedMesh | null = null;
  private softTex: THREE.Texture;

  private mat4 = new THREE.Matrix4();
  private zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private pos = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private scl = new THREE.Vector3(1, 1, 1);
  private col = new THREE.Color();
  private lastT = -1;

  constructor(private group: THREE.Group, placements: readonly DecorPlacement[], cableMeshes: CableItem[]) {
    this.cables = cableMeshes;
    this.softTex = radialTexture(rgba(C.paintPaleHex, 0.85));

    for (const p of placements) {
      if (p.kind === "drip" && this.drips.length < B.maxDrips) {
        this.drips.push({ x: p.x, topY: p.y, phase: p.phase, dropY: -1, rippleT: -1, rippleX: p.x });
      } else if (p.kind === "steam" && this.steams.length < B.maxSteamSources) {
        this.steams.push({ x: p.x, baseY: p.y, z: p.z, phase: p.phase });
      } else if (p.kind === "junctionBox") {
        this.leds.push({ x: p.x + p.w * 0.25, y: p.y + p.h * 0.28, z: p.z + p.r * 0.55, phase: p.phase, active: p.active, dim: p.dim });
        if (p.variant === "spark" && this.sparks.length < B.maxSparks) {
          this.sparks.push({ x: p.x, y: p.y - p.h * 0.1, z: p.z + p.r * 0.65, phase: p.phase });
        }
      } else if (p.kind === "neonTube") {
        this.neons.push({ x: p.x, y: p.y, z: p.z, w: p.w, phase: p.phase, active: p.active, dim: p.dim });
      }
    }

    const addMat = (color: string, opacity: number, map: THREE.Texture | null = null) =>
      new THREE.MeshBasicMaterial({
        color, map, blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, side: THREE.DoubleSide, opacity: Math.min(LT.decorGlowMax, opacity), fog: false,
      });

    if (this.drips.length > 0) {
      this.dripMesh = this.makeInst(new THREE.PlaneGeometry(F.dripWidthM, F.dripLengthM), addMat(C.paintPaleHex, LT.dripOpacity), this.drips.length);
      this.rippleMesh = this.makeInst(new THREE.RingGeometry(0.18, 0.26, 16), addMat(C.cyanDimHex, LT.dripOpacity), B.maxRipples);
    }
    if (this.steams.length > 0) {
      this.steamMesh = this.makeInst(new THREE.PlaneGeometry(F.steamSizeM, F.steamSizeM), addMat(C.paintPaleHex, LT.steamOpacity, this.softTex), this.steams.length * 2);
    }
    if (this.sparks.length > 0) {
      this.sparkMesh = this.makeInst(new THREE.PlaneGeometry(F.sparkSizeM, F.sparkSizeM), addMat(C.iceRareHex, LT.sparkOpacity, this.softTex), this.sparks.length);
    }
    if (this.leds.length > 0) {
      this.ledMesh = this.makeInst(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ color: C.cyanDimHex, fog: false }), this.leds.length);
    }
    if (this.neons.length > 0) {
      this.neonMesh = this.makeInst(new THREE.CylinderGeometry(0.032, 0.032, 1, 6), new THREE.MeshBasicMaterial({ color: C.cyanDimHex, fog: false }), this.neons.length);
    }
  }

  private makeInst(geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    for (let i = 0; i < count; i++) m.setMatrixAt(i, this.zeroMat);
    this.group.add(m);
    return m;
  }

  update(timeSec: number, camX: number): void {
    const dt = this.lastT < 0 ? 0.016 : Math.max(0, Math.min(0.05, timeSec - this.lastT));
    this.lastT = timeSec;
    const R = B.activeRadiusM;

    for (const c of this.cables) {
      if (Math.abs(c.baseX - camX) > R) continue;
      c.mesh.rotation.z = Math.sin(timeSec * F.cableSwaySpeed + c.phase) * F.cableSwayRad;
    }

    if (this.dripMesh && this.rippleMesh) {
      let ripIdx = 0;
      for (let i = 0; i < this.drips.length; i++) {
        const d = this.drips[i]!;
        if (Math.abs(d.x - camX) > R) {
          this.dripMesh.setMatrixAt(i, this.zeroMat);
          continue;
        }
        const cycle = (timeSec + d.phase) % 2.4;
        const fallT = d.topY / F.dripSpeedMps;
        if (cycle < fallT) {
          const y = d.topY - cycle * F.dripSpeedMps;
          this.pos.set(d.x, y, -2.55);
          this.scl.set(1, 1, 1);
          this.dripMesh.setMatrixAt(i, this.mat4.compose(this.pos, this.quat, this.scl));
        } else {
          this.dripMesh.setMatrixAt(i, this.zeroMat);
          const rt = cycle - fallT;
          if (rt < F.rippleDurationSec && ripIdx < B.maxRipples) {
            const k = rt / F.rippleDurationSec;
            const sc = (0.35 + k * F.rippleMaxScaleM) / 0.26;
            this.pos.set(d.x, 0.02, -2.4);
            this.quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
            this.scl.set(sc * (1 - k * 0.2), sc * (1 - k * 0.2), 1);
            this.rippleMesh.setMatrixAt(ripIdx++, this.mat4.compose(this.pos, this.quat, this.scl));
            this.quat.identity();
          }
        }
      }
      for (; ripIdx < B.maxRipples; ripIdx++) this.rippleMesh.setMatrixAt(ripIdx, this.zeroMat);
      this.dripMesh.instanceMatrix.needsUpdate = true;
      this.rippleMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.steamMesh) {
      let idx = 0;
      for (const s of this.steams) {
        const near = Math.abs(s.x - camX) <= R;
        for (let k = 0; k < 2; k++) {
          if (!near) { this.steamMesh.setMatrixAt(idx++, this.zeroMat); continue; }
          const age = ((timeSec + s.phase + k * (F.steamLifeSec * 0.5)) % F.steamLifeSec) / F.steamLifeSec;
          const sc = (0.55 + age * 0.9) * Math.sin(Math.PI * age);
          this.pos.set(s.x + Math.sin(timeSec + s.phase + k) * 0.14, s.baseY + age * F.steamRiseMps * F.steamLifeSec, s.z);
          this.scl.set(sc, sc, 1);
          this.steamMesh.setMatrixAt(idx++, this.mat4.compose(this.pos, this.quat, this.scl));
        }
      }
      this.steamMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.sparkMesh) {
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i]!;
        const period = F.sparkIntervalMinSec + (sp.phase % (F.sparkIntervalMaxSec - F.sparkIntervalMinSec));
        const local = (timeSec + sp.phase) % period;
        if (Math.abs(sp.x - camX) <= R && local < F.sparkDurationSec) {
          const sc = 0.7 + Math.sin((Math.PI * local) / F.sparkDurationSec) * 0.6;
          this.pos.set(sp.x, sp.y, sp.z);
          this.scl.set(sc, sc, 1);
          this.sparkMesh.setMatrixAt(i, this.mat4.compose(this.pos, this.quat, this.scl));
        } else {
          this.sparkMesh.setMatrixAt(i, this.zeroMat);
        }
      }
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.ledMesh) {
      for (let i = 0; i < this.leds.length; i++) {
        const l = this.leds[i]!;
        const on = l.active && Math.sin(timeSec * F.ledBlinkHz * Math.PI * 2 + l.phase) > 0.15;
        this.pos.set(l.x, l.y, l.z);
        this.scl.set(1, 1, 1);
        this.ledMesh.setMatrixAt(i, this.mat4.compose(this.pos, this.quat, this.scl));
        this.col.set(on ? C.cyanDimHex : C.silhouetteHex).multiplyScalar(on ? l.dim : 1);
        this.ledMesh.setColorAt(i, this.col);
      }
      this.ledMesh.instanceMatrix.needsUpdate = true;
      if (this.ledMesh.instanceColor) this.ledMesh.instanceColor.needsUpdate = true;
    }

    if (this.neonMesh) {
      for (let i = 0; i < this.neons.length; i++) {
        const n = this.neons[i]!;
        const flick = n.active && Math.sin(timeSec * F.neonFlickerHz + n.phase) * Math.sin(timeSec * 3.1 + n.phase * 2) > -0.35;
        this.pos.set(n.x, n.y, n.z);
        this.quat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
        this.scl.set(1, n.w, 1);
        this.neonMesh.setMatrixAt(i, this.mat4.compose(this.pos, this.quat, this.scl));
        this.col.set(flick ? C.cyanDimHex : C.wallDarkHex).multiplyScalar(flick ? n.dim * 0.85 : 0.7);
        this.neonMesh.setColorAt(i, this.col);
      }
      this.quat.identity();
      this.neonMesh.instanceMatrix.needsUpdate = true;
      if (this.neonMesh.instanceColor) this.neonMesh.instanceColor.needsUpdate = true;
    }
    void dt;
  }

  dispose(): void {
    for (const m of [this.dripMesh, this.rippleMesh, this.steamMesh, this.sparkMesh, this.ledMesh, this.neonMesh]) {
      if (!m) continue;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.removeFromParent();
    }
    this.softTex.dispose();
  }
}
