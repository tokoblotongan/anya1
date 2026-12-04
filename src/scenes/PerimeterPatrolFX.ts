// Penjaga patroli latar dengan senter volumetrik (tanpa SpotLight) & siluet anjing penjaga di balik pagar kawat belakang.
import * as THREE from "three";
import { FENCE_PATROL_TUNE as FP } from "../levels/levelConfig";
import { LIGHT_COLORS as LC } from "../levels/lightTune";
import type { AudioFX } from "./AudioFX";
import { floorWash, halo } from "./GlowKit";
import { coneGeometry, lightConeMaterial, toon } from "./ToonKit";

type GuardRig = {
  root: THREE.Group;
  arm: THREE.Group;
  beam: THREE.Mesh;
  spot: THREE.Mesh;
  cfg: (typeof FP.guards)[number];
  x: number;
  dir: 1 | -1;
};

export class PerimeterPatrolFX {
  readonly group = new THREE.Group();
  private guards: GuardRig[] = [];
  private houndRoot = new THREE.Group();
  private houndHead = new THREE.Group();
  private houndLegs: THREE.Mesh[] = [];
  private rippleRings: THREE.Mesh[] = [];
  private houndX = FP.hound.homeX;
  private houndDir: 1 | -1 = -1;
  private alerted = false;
  private barkTimer = 0;
  private barkPulse = 0;

  constructor(scene: THREE.Scene, rimHex: string) {
    this.group.name = "perimeterPatrolFX";
    const silMat = toon("#081018", 0.55, rimHex);
    const beamMat = lightConeMaterial(LC.beamCyan, FP.beamStrength);
    const coneGeo = coneGeometry(FP.beamRadiusM);

    for (const cfg of FP.guards) {
      const root = new THREE.Group();
      const x0 = (cfg.xMin + cfg.xMax) * 0.5;
      root.position.set(x0, 0, FP.patrolZ);

      // Siluet penjaga bertopi & bermantel di balik pagar kawat
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.28, 1.25, 8), silMat);
      body.position.y = 0.92;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), silMat);
      head.position.y = 1.68;
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 10), silMat);
      hat.position.y = 1.79;
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.18), silMat);
      legs.position.y = 0.21;

      const arm = new THREE.Group();
      arm.position.set(0.14, 1.32, 0.14);
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 6), new THREE.MeshBasicMaterial({ color: "#CBEAF8" }));
      torch.rotation.x = Math.PI / 2;
      torch.position.z = 0.22;

      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.scale.set(1, FP.beamLengthM, 1);
      beam.rotation.x = -Math.PI / 2 + 0.34;
      beam.position.z = 0.28;

      const gl = halo(LC.beamCyan, 0.65, 0.65, 0.85);
      gl.position.z = 0.31;
      arm.add(torch, beam, gl);
      root.add(body, head, hat, legs, arm);

      const spot = floorWash(LC.beamCyan, 2.3, 1.4, 0.24);
      spot.position.set(x0, 0.02, FP.patrolZ + 3.2);

      this.group.add(root, spot);
      this.guards.push({ root, arm, beam, spot, cfg, x: x0, dir: 1 });
    }

    this.buildHound(silMat);
    scene.add(this.group);
  }

  private buildHound(silMat: THREE.Material): void {
    const h = FP.hound;
    this.houndRoot.position.set(h.homeX, 0, h.z);

    // Tubuh anjing penjaga besar (hound tegap, telinga tegak runcing)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.46, 4, 8), silMat);
    torso.rotation.z = Math.PI / 2;
    torso.position.y = 0.54;
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), silMat);
    chest.position.set(0.22, 0.56, 0);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.32, 6), silMat);
    tail.position.set(-0.38, 0.66, 0);
    tail.rotation.z = 0.55;

    this.houndHead.position.set(0.36, 0.72, 0);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.18), silMat);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.12), silMat);
    snout.position.set(0.17, -0.02, 0);
    for (const sz of [-0.055, 0.055]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), silMat);
      ear.position.set(-0.02, 0.14, sz);
      this.houndHead.add(ear);
    }
    this.houndHead.add(skull, snout);

    const legGeo = new THREE.BoxGeometry(0.075, 0.42, 0.075);
    for (const [lx, lz] of [[0.22, 0.09], [0.22, -0.09], [-0.22, 0.09], [-0.22, -0.09]]) {
      const leg = new THREE.Mesh(legGeo, silMat);
      leg.position.set(lx, 0.21, lz);
      this.houndLegs.push(leg);
      this.houndRoot.add(leg);
    }

    // Gelombang riak suara visual di depan moncong saat menyalak (tanpa teks)
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.19, 20, 1, -0.7, 1.4),
        new THREE.MeshBasicMaterial({ color: "#CBEAF8", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.position.set(0.32, 0.02, 0);
      this.houndHead.add(ring);
      this.rippleRings.push(ring);
    }

    this.houndRoot.add(torso, chest, tail, this.houndHead);
    this.group.add(this.houndRoot);
  }

  update(dt: number, time: number, playerX: number, playerGrounded: boolean, audio: AudioFX): void {
    // 1. Patroli penjaga latar + sapuan senter ke arah dalam pagar
    for (const g of this.guards) {
      g.x += g.dir * g.cfg.speed * dt;
      if (g.x >= g.cfg.xMax) { g.x = g.cfg.xMax; g.dir = -1; }
      if (g.x <= g.cfg.xMin) { g.x = g.cfg.xMin; g.dir = 1; }
      g.root.position.x = g.x;
      g.root.position.y = Math.abs(Math.sin(time * 4.5 + g.cfg.phase)) * 0.025;
      const sweepRad = THREE.MathUtils.degToRad(
        g.cfg.sweepCenterDeg + Math.sin(time * 0.9 + g.cfg.phase) * g.cfg.sweepAmpDeg,
      );
      g.root.rotation.y = g.dir > 0 ? 0.35 : -0.35;
      g.arm.rotation.y = sweepRad - g.root.rotation.y;
      g.spot.position.x = g.x + Math.sin(sweepRad) * 3.8;
      g.spot.position.z = FP.patrolZ + Math.max(1.2, Math.cos(sweepRad) * 3.8);
    }

    // 2. Anjing penjaga di balik pagar belakang: sadar begitu Anya melewati pagar & melompati parit (x > 43.5)
    const h = FP.hound;
    const inSector = playerX >= h.triggerAfterDitchX && playerX <= h.activeMaxX;
    if (inSector && playerGrounded && !this.alerted) {
      this.alerted = true;
      this.barkTimer = 0; // langsung menyalak saat menyadari penyusup
    }

    if (this.alerted && playerX <= h.activeMaxX + 4) {
      // Menerjang menuju x Anya di sepanjang pagar, namun tertahan di z <= fenceStopZ (balik pagar kawat)
      const targetX = Math.max(43.5, Math.min(54.0, playerX));
      const dx = targetX - this.houndX;
      if (Math.abs(dx) > 0.25) {
        this.houndDir = dx > 0 ? 1 : -1;
        this.houndX += this.houndDir * Math.min(Math.abs(dx), 3.6 * dt);
      }
      this.houndRoot.position.x = this.houndX;
      // Mendekat ke pagar belakang lalu tertahan oleh kawat pagar
      const targetZ = inSector ? h.fenceStopZ : h.z;
      this.houndRoot.position.z += (targetZ - this.houndRoot.position.z) * Math.min(1, dt * 6);
      const yawToAnya = Math.atan2(0 - this.houndRoot.position.z, playerX - this.houndX);
      this.houndRoot.rotation.y = yawToAnya;

      this.barkTimer -= dt;
      if (inSector && this.barkTimer <= 0) {
        this.barkTimer = h.barkIntervalSec;
        this.barkPulse = 0.42;
        audio.guardDogBark(h.barkVol);
      }
    } else {
      // Berjaga mondar-mandir pelan di dekat penjaga sebelum Anya melompati parit
      this.houndX += this.houndDir * 0.7 * dt;
      if (this.houndX > h.homeX + h.patrolSpanM) this.houndDir = -1;
      if (this.houndX < h.homeX - h.patrolSpanM) this.houndDir = 1;
      this.houndRoot.position.x = this.houndX;
      this.houndRoot.position.z += (h.z - this.houndRoot.position.z) * Math.min(1, dt * 4);
      this.houndRoot.rotation.y = this.houndDir > 0 ? 0 : Math.PI;
    }

    // Animasi kuda-kuda menyalak & riak gelombang suara visual
    if (this.barkPulse > 0) this.barkPulse = Math.max(0, this.barkPulse - dt);
    const snap = this.barkPulse > 0 ? Math.sin((this.barkPulse / 0.42) * Math.PI) : 0;
    this.houndHead.rotation.z = snap * 0.28;
    this.houndRoot.position.y = snap * 0.08;
    this.houndLegs.forEach((leg, i) => {
      const stride = this.alerted ? snap * 0.22 : Math.sin(time * 5) * 0.14;
      leg.rotation.z = (i < 2 ? 1 : -1) * stride;
    });
    this.rippleRings.forEach((ring, idx) => {
      const t = this.barkPulse > 0 ? Math.max(0, 1 - this.barkPulse / 0.42 - idx * 0.25) : 0;
      const mat = ring.material as THREE.MeshBasicMaterial;
      if (t > 0 && t < 1) {
        mat.opacity = (1 - t) * 0.75;
        ring.scale.setScalar(0.8 + t * 2.4);
        ring.position.x = 0.3 + t * 0.45;
      } else {
        mat.opacity = 0;
      }
    });
  }
}
