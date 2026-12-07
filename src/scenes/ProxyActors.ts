// Proksi visual Anya (pembuatan ulang prosedural 3D), anjing Wire Fox Terrier, dan penjaga.
// Hanya visual: posisi/pose dibaca dari Level1Logic tanpa mengubah fisika/hitbox.
import * as THREE from "three";
import { LIGHT_COLORS as LC, LIGHT_TUNE as LT } from "../levels/lightTune";
import { PLAYER_TUNE, PROP_COLORS as C } from "../levels/levelConfig";
import type { PlayerDimensions } from "../levels/LevelSchema";
import { toon } from "./ToonKit";
import type { Pose } from "./PlayerController";

export type ActorPose = {
  x: number; y: number; vx: number; vy?: number; facing: 1 | -1; pose: Pose;
  grounded: boolean; sliding?: boolean; pushing: boolean; climbing: boolean; frozen: boolean;
  groundSlope?: number; groundY?: number;
  camX?: number; camZ?: number; playerZ?: number;
  flashHit?: number; lightDirX?: number; lightDirY?: number;
  fogColor?: THREE.Color; fogDensity?: number; fogK?: number;
};
export interface ActorView { root: THREE.Object3D; update(s: ActorPose, dt: number): void }

/** Material aktor: rim biru lebih kuat dan kabut dikurangi, supaya terbaca di depan latar. */
const A = (hex: string, rim: number, rimHex: string, emissive = "#000000") =>
  toon(hex, rim * LT.actorRimBoost, rimHex, emissive, LT.actorFogK);

const caps = (r: number, len: number, mat: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
const sph = (r: number, mat: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
const limb = (mesh: THREE.Mesh, y: number) => { const g = new THREE.Group(); mesh.position.y = -y; g.add(mesh); return g; };
const lerpAngle = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);

export class AnyaProxy implements ActorView {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private armL: THREE.Group;
  private armR: THREE.Group;
  private legL: THREE.Group;
  private legR: THREE.Group;
  private phase = 0;
  private yaw = Math.PI / 2 - 0.35;

  constructor(accentHex: string, rimHex: string, private dims: PlayerDimensions) {
    const W = PLAYER_TUNE.width, H = dims.standH;
    const coat = A(accentHex, 1.0, rimHex);
    const skin = A(C.skin, 0.7, rimHex);
    const hair = A(C.hair, 0.4, rimHex);
    const pants = A(C.pants, 0.5, rimHex);
    const boots = A(C.boots, 0.6, rimHex);
    const headR = W * 0.25;
    const head = sph(headR, skin);
    head.position.y = H - headR;
    const cap = sph(headR, hair);
    cap.position.set(0, H - headR, -headR * 0.2);
    const torso = caps(W * 0.30, H * 0.22, coat);
    torso.position.y = H * 0.57;
    this.body.add(torso, head, cap);

    const legR = W * 0.13, hipY = H * 0.44, bootLen = H * 0.08;
    const mkLeg = (z: number) => {
      const g = new THREE.Group();
      const leg = caps(legR, H * 0.22, pants);
      leg.position.y = -H * 0.14;
      const boot = caps(legR, bootLen, boots);
      boot.position.y = -(hipY - bootLen * 0.5 - legR);
      g.add(leg, boot);
      g.position.set(0, hipY, z);
      this.body.add(g);
      return g;
    };
    this.legL = mkLeg(W * 0.17);
    this.legR = mkLeg(-W * 0.17);

    const armR = W * 0.10, shoulderY = H * 0.72;
    const mkArm = (z: number) => {
      const g = limb(caps(armR, H * 0.20, coat), H * 0.13);
      const hand = sph(armR, skin);
      hand.position.y = -H * 0.24;
      g.add(hand);
      g.position.set(0, shoulderY, z);
      this.body.add(g);
      return g;
    };
    this.armL = mkArm(W * 0.38);
    this.armR = mkArm(-W * 0.38);
    this.root.add(this.body);
  }

  setLeashVisible(_v: boolean): void {}

  update(s: ActorPose, dt: number): void {
    const W = PLAYER_TUNE.width, H = this.dims.standH;
    this.root.position.set(s.x, s.y, s.playerZ ?? 0);
    this.yaw = lerpAngle(this.yaw, s.facing > 0 ? Math.PI / 2 - 0.35 : -Math.PI / 2 + 0.35, dt * 10);
    this.root.rotation.y = this.yaw;

    const speed = Math.abs(s.vx);
    this.phase += dt * (s.climbing ? 6 : 3 + speed * 2.6);
    const sw = Math.sin(this.phase);
    let sy = 1, pitch = 0, by = 0, legA = 0, armA = 0, armBase = 0;

    if (s.pose === "crawl") {
      const crawlScale = Math.min(1, this.dims.crawlH / W);
      sy = crawlScale; pitch = Math.PI / 2; by = this.dims.crawlH * 0.45;
      legA = speed > 0.1 ? sw * 0.45 : 0; armA = speed > 0.1 ? sw * 0.45 : 0; armBase = -0.35;
    } else if (s.sliding) {
      sy = this.dims.crouchH / H;
      pitch = Math.atan(s.groundSlope ?? 0) - 0.35;
      legA = 0.55; armBase = -0.7;
    } else if (s.pose === "crouch") {
      sy = this.dims.crouchH / H;
      pitch = 0.18; legA = speed > 0.1 ? sw * 0.35 : 0.3; armBase = -0.25;
    } else if (s.climbing) {
      armBase = -2.3; armA = sw * 0.45; legA = sw * 0.55;
    } else if (s.pushing) {
      pitch = 0.35; armBase = -1.3; legA = speed > 0.1 ? sw * 0.45 : 0;
    } else if (!s.grounded) {
      pitch = (s.vy ?? 0) > 0.2 ? 0.22 : 0.04;
      legA = (s.vy ?? 0) > 0.2 ? 0.5 : 0.2; armBase = -0.65;
    } else if (speed >= 3.2) {
      pitch = 0.2; legA = sw * 0.85; armA = sw * 0.75;
    } else if (speed > 0.15) {
      pitch = 0.08; legA = sw * 0.5; armA = sw * 0.4;
    } else {
      armBase = sw * 0.03;
    }

    const k = Math.min(1, dt * 12);
    this.body.scale.set(s.pose === "crawl" ? sy : 1, sy, s.pose === "crawl" ? sy : 1);
    this.body.position.y += (by - this.body.position.y) * k;
    this.body.rotation.x += (pitch - this.body.rotation.x) * k;
    this.legL.rotation.x = legA;
    this.legR.rotation.x = s.pose === "crouch" || s.sliding || !s.grounded ? -legA * 0.6 : -legA;
    this.armL.rotation.x = armBase - armA;
    this.armR.rotation.x = armBase + armA;
  }
}

export class DogProxy implements ActorView {
  root = new THREE.Group();
  private legs: THREE.Group[] = [];
  private tail: THREE.Group;
  private head: THREE.Group;
  private phase = 0;
  private yaw = -Math.PI / 2;

  constructor(rimHex: string) {
    const white = A(C.dogWhite, 1.1, rimHex);
    const patch = A(C.dogPatch, 0.6, rimHex);
    const body = caps(0.12, 0.3, white);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.33;
    const saddle = sph(0.1, patch);
    saddle.scale.set(1.15, 0.5, 1.4);
    saddle.position.set(0, 0.43, -0.03);
    this.root.add(body, saddle);
    this.head = new THREE.Group();
    this.head.position.set(0, 0.45, 0.24);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.17), white);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.13), white);
    snout.position.set(0, -0.03, 0.13);
    const nose = sph(0.025, A("#0B0B0B", 0, rimHex));
    nose.position.set(0, -0.01, 0.2);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), patch);
      ear.position.set(0.055 * s, 0.09, -0.01);
      ear.rotation.z = -0.5 * s;
      this.head.add(ear);
    }
    this.head.add(skull, snout, nose);
    this.root.add(this.head);
    // kalung transmiter logam + kunci akses tergantung
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 14), A("#3A4652", 0.8, "#CBEAF8"));
    collar.rotation.x = Math.PI / 2 - 0.4;
    collar.position.set(0, 0.4, 0.18);
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.012), new THREE.MeshToonMaterial({ color: "#9FA9A0", emissive: "#2C3A3E" }));
    key.position.set(0, 0.32, 0.25);
    const led = sph(0.012, new THREE.MeshBasicMaterial({ color: "#6FE3FF" }));
    led.position.set(0.05, 0.37, 0.24);
    this.root.add(collar, key, led);
    for (const [x, z] of [[0.07, 0.15], [-0.07, 0.15], [0.07, -0.15], [-0.07, -0.15]]) {
      const l = limb(caps(0.03, 0.16, white), 0.11);
      l.position.set(x, 0.26, z);
      this.legs.push(l);
      this.root.add(l);
    }
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.42, -0.24);
    const t = caps(0.022, 0.12, white);
    t.position.y = 0.08;
    this.tail.add(t);
    this.tail.rotation.x = -0.3;
    this.root.add(this.tail);
  }

  update(s: ActorPose, dt: number): void {
    this.root.position.set(s.x, s.y, 0.25);
    const targetYaw = s.facing > 0 ? Math.PI / 2 - 0.35 : -Math.PI / 2 + 0.35;
    this.yaw = lerpAngle(this.yaw, targetYaw, dt * 9);
    this.root.rotation.y = this.yaw;
    const speed = Math.abs(s.vx);
    this.phase += dt * (6 + speed * 4);
    const sw = Math.sin(this.phase);
    const amp = speed > 0.2 ? 0.7 : 0;
    this.legs.forEach((l, i) => (l.rotation.x = (i === 0 || i === 3 ? sw : -sw) * amp));
    const low = s.pose !== "stand";
    this.root.scale.y += ((low ? 0.75 : 1) - this.root.scale.y) * Math.min(1, dt * 10);
    this.tail.rotation.z = Math.sin(this.phase * 2.5) * (s.frozen ? 0.9 : 0.35); // ekor bergoyang
    this.head.rotation.x = s.frozen ? -0.4 : Math.sin(this.phase * 0.5) * 0.05;
  }
}

/** Penjaga bermantel di catwalk dengan senter. */
export function buildSentry(rimHex: string): THREE.Group {
  const g = new THREE.Group();
  const coat = A("#0E161E", 0.7, rimHex);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.25, 10), coat);
  body.position.y = 0.95;
  const head = sph(0.13, A("#1A222A", 0.6, rimHex));
  head.position.y = 1.72;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12), coat);
  hat.position.y = 1.82;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 10), coat);
  crown.position.y = 1.9;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.2), A("#080C10", 0, rimHex));
  legs.position.y = 0.2;
  const arm = caps(0.06, 0.4, coat);
  arm.rotation.x = -1.1;
  arm.position.set(0.2, 1.3, 0.22);
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 8), new THREE.MeshBasicMaterial({ color: "#CBEAF8" }));
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0.2, 1.15, 0.5);
  g.add(body, head, hat, crown, legs, arm, torch);
  return g;
}
