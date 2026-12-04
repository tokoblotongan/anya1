// Penjaga jauh di kabut dengan senter ke arah wilayah Anya + kawanan 3 serigala pemburu (pagar s2 -> gudang/atap s4).
import * as THREE from "three";
import { FENCE_PATROL_TUNE as FP } from "../levels/levelConfig";
import { LIGHT_COLORS as LC } from "../levels/lightTune";
import type { AudioFX } from "./AudioFX";
import { floorWash, halo } from "./GlowKit";
import { coneGeometry, lightConeMaterial, toon } from "./ToonKit";
import type { WolfAudioPhase } from "./WolfAudioBank";
import { createWolfRig, type WolfRig } from "./WolfPackBuilder";

type GuardRig = {
  root: THREE.Group; arm: THREE.Group; spot: THREE.Mesh;
  cfg: (typeof FP.guards)[number]; x: number; dir: 1 | -1;
};

export class PerimeterPatrolFX {
  readonly group = new THREE.Group();
  private guards: GuardRig[] = [];
  private wolves: WolfRig[] = [];
  private fenceDust: THREE.Mesh[] = [];
  private fenceAlerted = false;
  private warehouseMode = false;
  private barkTimer = 1.2;
  private visualPulseTimer = 0.6;
  private rattleTimer = 0;

  constructor(scene: THREE.Scene, rimHex: string) {
    this.group.name = "perimeterPatrolFX";
    const silMat = toon("#0A131C", 0.45, rimHex);
    const beamMat = lightConeMaterial(LC.beamCyan, FP.beamStrength);
    const coneGeo = coneGeometry(FP.beamRadiusM);

    for (const cfg of FP.guards) {
      const root = new THREE.Group();
      const x0 = (cfg.xMin + cfg.xMax) * 0.5;
      root.position.set(x0, 0, FP.patrolZ);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.3, 8), silMat);
      body.position.y = 0.94;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), silMat);
      head.position.y = 1.72;
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 10), silMat);
      hat.position.y = 1.83;
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.18), silMat);
      legs.position.y = 0.21;

      const arm = new THREE.Group();
      arm.position.set(0.14, 1.35, 0.14);
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.18, 6), new THREE.MeshBasicMaterial({ color: "#CBEAF8" }));
      torch.rotation.x = Math.PI / 2;
      torch.position.z = 0.22;

      const beam = new THREE.Mesh(coneGeo, beamMat);
      beam.scale.set(1, FP.beamLengthM, 1);
      beam.rotation.x = -Math.PI / 2 + 0.16;
      beam.position.z = 0.28;

      const gl = halo(LC.beamCyan, 0.65, 0.65, 0.85);
      gl.position.z = 0.31;
      arm.add(torch, beam, gl);
      root.add(body, head, hat, legs, arm);

      const spot = floorWash(LC.beamCyan, 3.0, 1.8, 0.22);
      spot.position.set(x0, 0.02, -1.2);
      this.group.add(root, spot);
      this.guards.push({ root, arm, spot, cfg, x: x0, dir: 1 });
    }

    const p = FP.pack;
    for (let i = 0; i < p.count; i++) {
      const w = createWolfRig(rimHex, i, p.distantHomeX, p.distantZ);
      this.wolves.push(w);
      this.group.add(w.root);
    }
    for (let i = 0; i < 4; i++) {
      const dust = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color: "#8FA8BC", transparent: true, opacity: 0, depthWrite: false }),
      );
      this.fenceDust.push(dust);
      this.group.add(dust);
    }
    scene.add(this.group);
  }

  update(dt: number, time: number, playerX: number, playerY: number, playerGrounded: boolean, crateX: number, audio: AudioFX): void {
    this.updateGuards(dt, time);
    this.updateWolves(dt, time, playerX, playerY, playerGrounded, crateX, audio);
  }

  private updateGuards(dt: number, time: number): void {
    for (const g of this.guards) {
      g.x += g.dir * g.cfg.speed * dt;
      if (g.x >= g.cfg.xMax) { g.x = g.cfg.xMax; g.dir = -1; }
      if (g.x <= g.cfg.xMin) { g.x = g.cfg.xMin; g.dir = 1; }
      g.root.position.x = g.x;
      g.root.position.y = Math.abs(Math.sin(time * 4.2 + g.cfg.phase)) * 0.025;
      const sweepRad = THREE.MathUtils.degToRad(
        g.cfg.sweepCenterDeg + Math.sin(time * 0.85 + g.cfg.phase) * g.cfg.sweepAmpDeg,
      );
      g.root.rotation.y = g.dir > 0 ? 0.25 : -0.25;
      g.arm.rotation.y = sweepRad - g.root.rotation.y;
      const reach = FP.beamLengthM * 0.88;
      g.spot.position.x = g.x + Math.sin(sweepRad) * reach;
      g.spot.position.z = FP.patrolZ - Math.cos(sweepRad) * reach;
    }
  }

  private updateWolves(
    dt: number, time: number, playerX: number, playerY: number, playerGrounded: boolean, crateX: number, audio: AudioFX,
  ): void {
    const p = FP.pack;
    if (playerX >= p.ditchTriggerX && playerX < p.warehouseTriggerX && playerGrounded && !this.fenceAlerted) {
      this.fenceAlerted = true;
      this.barkTimer = 0.05;
    }
    if (playerX >= p.warehouseTriggerX && !this.warehouseMode) {
      this.warehouseMode = true;
      this.barkTimer = 0.1;
      this.wolves.forEach((w, i) => {
        w.x = p.warehouseEntryX - i * 1.1;
        w.z = -0.55 + (i - 1) * 0.42;
      });
    }

    const onAnnexRoof = this.warehouseMode && playerX >= p.annexRoofX && playerY >= p.annexRoofY;
    let avgDistToAnya = 30;
    let atFenceCount = 0;

    this.wolves.forEach((w, i) => {
      let tx = w.x, tz = w.z, spd = 1.0, moving = false;
      if (!this.warehouseMode && !this.fenceAlerted) {
        tx = p.distantHomeX + w.offsetX + Math.sin(time * 0.6 + w.phase) * 2.2;
        tz = p.distantZ + w.offsetZ;
        spd = 1.2;
        moving = true;
      } else if (!this.warehouseMode && this.fenceAlerted) {
        const clampX = Math.max(43.2, Math.min(p.fenceEndX - 1.5, playerX));
        tx = clampX + (i - 1) * 0.72;
        tz = p.fenceStopZ - (i % 2) * 0.12;
        spd = p.chargeSpeed;
        moving = Math.hypot(tx - w.x, tz - w.z) > 0.18;
        if (w.z >= p.fenceStopZ - 0.35 && playerX <= p.fenceEndX + 2) atFenceCount++;
      } else if (onAnnexRoof) {
        const footX = Math.min(p.annexWallX, crateX + 0.55);
        tx = footX - 0.35 - i * 0.52;
        tz = -0.35 + (i - 1) * 0.38;
        spd = p.warehouseChaseSpeed;
        moving = Math.hypot(tx - w.x, tz - w.z) > 0.2;
      } else {
        const ang = time * 2.35 + (i * Math.PI * 2) / p.count;
        const center = Math.min(p.annexWallX - 1.2, Math.max(101.5, playerX - 0.6));
        tx = center + Math.cos(ang) * p.crateOrbitRadiusM;
        tz = -0.25 + Math.sin(ang) * 0.72;
        spd = p.warehouseChaseSpeed;
        moving = true;
      }

      const dx = tx - w.x;
      const dz = tz - w.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.04) {
        const step = Math.min(dist, spd * dt);
        w.x += (dx / dist) * step;
        w.z += (dz / dist) * step;
      }
      w.root.position.x = w.x;
      w.root.position.z = w.z;
      const lookX = onAnnexRoof ? Math.max(playerX, crateX) : moving && !this.fenceAlerted ? tx : playerX;
      const lookZ = onAnnexRoof ? 0 : moving && !this.fenceAlerted ? tz : 0;
      w.root.rotation.y = Math.atan2(-(lookZ - w.z), lookX - w.x);

      if (w.barkPulse > 0) w.barkPulse = Math.max(0, w.barkPulse - dt);
      const snap = w.barkPulse > 0 ? Math.sin((w.barkPulse / 0.4) * Math.PI) : 0;
      const climbHop = onAnnexRoof && !moving ? Math.abs(Math.sin(time * 5.2 + w.phase)) * 0.48 : 0;
      const fenceLunge = !this.warehouseMode && atFenceCount > 0 ? Math.max(0, Math.sin(time * 8.5 + w.phase)) * 0.24 : 0;
      w.root.position.y = climbHop + fenceLunge * 0.45 + snap * 0.06;
      w.root.rotation.z = climbHop > 0.05 ? 0.42 : fenceLunge > 0.05 ? 0.22 : 0;
      w.head.rotation.z = snap * 0.24 + (onAnnexRoof ? 0.28 : 0);
      w.jaw.rotation.z = -(0.12 + snap * 0.42);
      w.tail.rotation.z = Math.sin(time * 10 + w.phase) * 0.25;

      const stride = moving ? Math.sin(time * (spd * 2.4) + w.phase) * 0.48 : snap * 0.25;
      w.legs.forEach((leg, li) => {
        leg.rotation.z = (li < 2 ? 1 : -1) * stride;
      });
      w.ripples.forEach((ring, ri) => {
        const t = w.barkPulse > 0 ? Math.max(0, 1 - w.barkPulse / 0.4 - ri * 0.25) : 0;
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = t > 0 && t < 1 ? (1 - t) * 0.72 : 0;
        if (mat.opacity > 0) {
          ring.scale.setScalar(0.8 + t * 2.2);
          ring.position.x = 0.34 + t * 0.42;
        }
      });
      avgDistToAnya = Math.min(avgDistToAnya, Math.hypot(playerX - w.x, 0 - w.z));
    });

    this.fenceDust.forEach((d, idx) => {
      const mat = d.material as THREE.MeshBasicMaterial;
      if (atFenceCount > 0 && !this.warehouseMode) {
        const w = this.wolves[idx % this.wolves.length];
        const cyc = (time * 2.4 + idx * 0.31) % 1;
        d.position.set(w.x + Math.sin(time * 12 + idx) * 0.15, 0.55 + cyc * 0.85, FP.backFenceZ + 0.05);
        d.scale.setScalar(0.6 + cyc * 1.4);
        mat.opacity = (1 - cyc) * 0.45;
      } else {
        mat.opacity = 0;
      }
    });

    // Penentuan fase audio MP3 & kedekatan ke Anya:
    // - far: setelah pagar utama (x >= 22) sebelum melompati parit (x < 43.5)
    // - fence: mendarat di seberang parit (x >= 43.5) hingga menjauh melewati ujung pagar (x <= 66.5)
    // - silent: saat berada di area lampu sorot s3 (x = 66.5..103.5)
    // - chase: masuk area gudang (x >= 103.5) mengejar di peti & memanjat atap annex
    let audioPhase: WolfAudioPhase = "silent";
    let proximity = 0.3;
    if (this.warehouseMode) {
      audioPhase = "chase";
      proximity = Math.max(0.45, Math.min(1, 1 - (avgDistToAnya - 2) / 18));
    } else if (this.fenceAlerted && playerX <= p.fenceFadeOutEndX) {
      audioPhase = "fence";
      const fenceFade = playerX > p.fenceEndX ? Math.max(0.15, 1 - (playerX - p.fenceEndX) / (p.fenceFadeOutEndX - p.fenceEndX)) : 1;
      const distFactor = Math.max(0.35, Math.min(1, 1 - (avgDistToAnya - 7) / 14));
      proximity = fenceFade * distFactor;
    } else if (!this.fenceAlerted && playerX >= 22 && playerX < p.ditchTriggerX) {
      audioPhase = "far";
      proximity = 0.5 + 0.5 * ((playerX - 22) / (p.ditchTriggerX - 22));
    }

    const mp3Playing = audio.updateWolfAudio(dt, audioPhase, proximity);

    // Sinkronkan animasi gonggongan visual mulut/taring & gelombang riak saat fase aktif
    if (audioPhase !== "silent") {
      this.visualPulseTimer -= dt;
      if (this.visualPulseTimer <= 0) {
        this.visualPulseTimer = audioPhase === "far" ? FP.audio.pulseIntervalSec * 1.6 : FP.audio.pulseIntervalSec;
        const lead = this.wolves[Math.floor(time * 3) % this.wolves.length];
        lead.barkPulse = 0.4;
      }
    }

    // Fallback WebAudio sintetis bila file MP3 gagal dimuat / offline
    if (audioPhase !== "silent" && !mp3Playing) {
      this.barkTimer -= dt;
      if (this.barkTimer <= 0) {
        if (audioPhase === "far") {
          this.barkTimer = p.distantBarkIntervalSec;
          audio.wolfPackBark(p.distantBarkVol, p.distantBarkMuffleHz, 0.96);
        } else {
          this.barkTimer = p.fenceBarkIntervalSec;
          audio.wolfPackBark(p.fenceBarkVol * proximity, p.fenceBarkMuffleHz, 0.92 + (playerX % 3) * 0.04);
        }
      }
    }

    if (atFenceCount > 0 && !this.warehouseMode) {
      this.rattleTimer -= dt;
      if (this.rattleTimer <= 0) {
        this.rattleTimer = 1.65;
        audio.fenceRattle(0.11);
      }
    }
  }
}
