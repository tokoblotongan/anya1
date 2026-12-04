// Proksi visual Anya, anjing Wire Fox Terrier, dan penjaga: primitif + animasi prosedural.
// Hanya visual: posisi/pose dibaca dari Level1Logic. anya.glb (src/character3d/) bisa
// menggantikan AnyaProxy kapan saja selama mengikuti antarmuka ActorView yang sama.
import * as THREE from "three";
import { LIGHT_COLORS as LC, LIGHT_TUNE as LT } from "../levels/lightTune";
import { PROP_COLORS as C, TERRAIN_TUNE } from "../levels/levelConfig";
import { toon } from "./ToonKit";
import type { Pose } from "./PlayerController";

export type ActorPose = {
  x: number; y: number; vx: number; facing: 1 | -1; pose: Pose;
  grounded: boolean; sliding?: boolean; pushing: boolean; climbing: boolean; frozen: boolean;
  groundSlope?: number;
};
export interface ActorView { root: THREE.Object3D; update(s: ActorPose, dt: number): void }

/** Material aktor: rim biru lebih kuat dan kabut dikurangi, supaya terbaca di depan latar. */
const A = (hex: string, rim: number, rimHex: string, emissive = "#000000") =>
  toon(hex, rim * LT.actorRimBoost, rimHex, emissive, LT.actorFogK);

const caps = (r: number, len: number, mat: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
const sph = (r: number, mat: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
const limb = (mesh: THREE.Mesh, y: number) => { const g = new THREE.Group(); mesh.position.y = -y; g.add(mesh); return g; };
const lerpAngle = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k);
const DEG2RAD = Math.PI / 180;

export class AnyaProxy implements ActorView {
  root = new THREE.Group();
  private body = new THREE.Group(); // pivot pinggul
  private torso = new THREE.Group();
  private legL: THREE.Group; private legR: THREE.Group;
  private kneeL: THREE.Group; private kneeR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group;
  private leash: THREE.Mesh;
  private phase = 0; private balancePhase = 0;
  private yaw = Math.PI / 2;
  private prevVx = 0;
  private prevGrounded = true;
  private dip = 0; // tekuk lutut sesaat saat mendarat
  private slopeTilt = 0;
  private slideMix = 0; private crestMix = 0;

  constructor(accentHex: string, rimHex: string) {
    const jacket = A(accentHex, 0.9, rimHex, LC.jacketGlow); // titik fokus hangat
    const skin = A(C.skin, 0.6, rimHex);
    const hair = A(C.hair, 0.8, rimHex);
    const pants = A(C.pants, 0.7, rimHex);
    const boots = A(C.boots, 0.6, rimHex);
    this.body.position.y = 0.62;
    this.root.add(this.body);
    this.body.add(this.torso);
    // jaket hujan: badan + rok jaket melebar + kerah tinggi + tudung
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.21, 0.5, 12), jacket);
    coat.position.y = 0.2;
    const chest = caps(0.15, 0.2, jacket);
    chest.position.y = 0.4;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 10), jacket);
    collar.position.y = 0.6;
    const hood = sph(0.15, jacket);
    hood.scale.set(1, 0.7, 0.9);
    hood.position.set(0, 0.58, -0.1);
    const head = sph(0.12, skin);
    head.position.y = 0.75;
    const hairCap = sph(0.135, hair);
    hairCap.scale.set(1.05, 1, 1.08);
    hairCap.position.set(0, 0.78, -0.02);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.17, 12, 1, true), hair);
    bob.position.set(0, 0.7, -0.02);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), hair);
    bangs.position.set(0, 0.82, 0.1);
    this.torso.add(coat, chest, collar, hood, head, hairCap, bob, bangs);
    // kaki: paha, lutut, betis + bot
    const mkLeg = (side: number): [THREE.Group, THREE.Group] => {
      const thigh = limb(caps(0.06, 0.2, pants), 0.15);
      thigh.position.set(0.08 * side, 0, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.3;
      const shin = caps(0.055, 0.16, pants);
      shin.position.y = -0.12;
      const boot = caps(0.07, 0.08, boots);
      boot.position.set(0, -0.26, 0.02);
      knee.add(shin, boot);
      thigh.add(knee);
      this.body.add(thigh);
      return [thigh, knee];
    };
    [this.legL, this.kneeL] = mkLeg(1);
    [this.legR, this.kneeR] = mkLeg(-1);
    const mkArm = (side: number) => {
      const a = limb(caps(0.05, 0.26, jacket), 0.18);
      a.position.set(0.19 * side, 0.52, 0);
      const hand = sph(0.045, skin);
      hand.position.y = -0.36;
      a.add(hand);
      this.torso.add(a);
      return a;
    };
    this.armL = mkArm(1);
    this.armR = mkArm(-1);
    // tali tuntun kosong yang tergulung di tangan (cerita tanpa kata)
    this.leash = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 5, 14), A("#1B1F25", 0.5, rimHex));
    this.leash.position.set(0, -0.42, 0.02);
    this.armR.add(this.leash);
  }

  setLeashVisible(v: boolean) { this.leash.visible = v; }

  update(s: ActorPose, dt: number): void {
    this.root.position.set(s.x, s.y, 0);
    const targetYaw = s.facing > 0 ? Math.PI / 2 - 0.3 : -Math.PI / 2 + 0.3;
    this.yaw = lerpAngle(this.yaw, targetYaw, dt * 10);
    this.root.rotation.y = this.yaw;
    const sp = TERRAIN_TUNE.slidePose;
    const sliding = !!s.sliding && TERRAIN_TUNE.enabled;
    const blendT = Math.max(0.03, sp.blendSec);
    const mixK = dt > 0 ? Math.min(1, dt / blendT) : 1;
    this.slideMix += ((sliding ? 1 : 0) - this.slideMix) * mixK;
    // Fase refleks keseimbangan saat melangkah melewati puncak bukit menuju turunan (4°..15°)
    const rawSlope = s.groundSlope ?? 0;
    const downhillSigned = -rawSlope * s.facing; // > 0 saat lereng menurun searah hadap
    const slopeDeg = Math.abs(Math.atan(rawSlope)) / DEG2RAD;
    const wantCrest = TERRAIN_TUNE.enabled && s.grounded && !sliding && s.pose === "stand" && downhillSigned > 0.06
      ? Math.min(1, Math.max(0, (slopeDeg - 3.5) / 11.5))
      : 0;
    this.crestMix += (wantCrest - this.crestMix) * (dt > 0 ? Math.min(1, dt * 8) : 1);
    const slopeAngle = TERRAIN_TUNE.enabled && s.grounded && !s.climbing ? Math.atan(rawSlope) : 0;
    const tiltFactor = TERRAIN_TUNE.bodyTiltK + (1 - TERRAIN_TUNE.bodyTiltK) * this.slideMix;
    this.slopeTilt += (slopeAngle * tiltFactor - this.slopeTilt) * Math.min(1, dt * 12);
    this.root.rotation.z = this.slopeTilt;
    const speed = Math.abs(s.vx);
    this.phase += dt * (s.pose === "crawl" ? 7 : 4 + speed * 2.6);
    this.balancePhase += dt * (3.2 + speed * 1.45);
    const sw = Math.sin(this.phase);
    const bal = Math.sin(this.balancePhase);
    const bal2 = Math.cos(this.balancePhase * 1.35);
    const run = Math.min(1, Math.max(0, (speed - 2.6) / 2));
    const moving = speed > 0.15 && s.grounded && !sliding;
    let hipY = 0.62, pitch = 0, legAmp = moving ? 0.55 + run * 0.35 : 0, armAmp = legAmp * 0.9;
    let kneeBend = 0, armLift = 0;
    if (!sliding && s.pose === "crouch") { hipY = 0.36; pitch = 0.35; kneeBend = 1.4; armAmp *= 0.4; }
    if (!sliding && s.pose === "crawl") { hipY = 0.3; pitch = 1.35; kneeBend = 1.5; legAmp = moving ? 0.35 : 0; armAmp = legAmp; armLift = 1.3; }
    if (!s.grounded && !s.climbing) { legAmp = 0; kneeBend = 0.9; armLift = 0.6; }
    if (s.pushing) { pitch = 0.4; armLift = 1.3; }
    if (s.climbing) { armLift = 2.8; kneeBend = 1.0; pitch = 0.2; }
    if (s.frozen) { pitch = 0.6; hipY = 0.4; kneeBend = 1.3; armLift = 1.0; }
    pitch += run * 0.18;
    if (dt > 0 && !sliding) {
      const acc = ((s.vx - this.prevVx) / dt) * s.facing;
      pitch += Math.max(-0.12, Math.min(0.2, acc * 0.012)) * (s.grounded ? 1 : 0.3);
      if (!this.prevGrounded && s.grounded && !s.climbing) this.dip = 0.12;
      this.dip += (0 - this.dip) * Math.min(1, dt * 9);
    }
    this.prevVx = s.vx;
    this.prevGrounded = s.grounded;
    hipY -= this.dip;
    kneeBend += this.dip * 5;
    // Pengaruh halus puncak bukit: pinggul sedikit merendah, badan menahan ke belakang, tangan mulai terbuka
    const cm = this.crestMix * (1 - this.slideMix);
    hipY -= 0.07 * cm;
    pitch -= 0.18 * cm;
    kneeBend += 0.22 * cm;
    armLift += 0.34 * cm;
    // Pose terperosok dinamis saat meluncur: kaki menjejak asimetris + lengan mengayun menjaga keseimbangan
    const sm = this.slideMix;
    const amp = sp.balanceWaveAmp;
    const leanBack = -sp.leanBackDeg * DEG2RAD + bal2 * 0.07;
    const leadLeg = -sp.legForwardDeg * DEG2RAD + bal * 0.08;
    const trailLeg = -sp.trailLegDeg * DEG2RAD - bal * 0.09;
    const spreadRad = sp.armSpreadDeg * DEG2RAD;
    hipY = hipY * (1 - sm) + (0.37 + Math.abs(bal) * 0.025) * sm;
    pitch = pitch * (1 - sm) + leanBack * sm;
    kneeBend = kneeBend * (1 - sm) + (0.24 + Math.max(0, bal) * 0.12) * sm;
    const k = Math.min(1, dt * 13);
    this.body.position.y += (hipY + (moving ? Math.abs(sw) * 0.03 : 0) - this.body.position.y) * k;
    this.torso.rotation.x += (pitch - this.torso.rotation.x) * k;
    this.torso.rotation.z = bal * 0.08 * sm + bal * 0.03 * cm;
    const walkLegL = sw * legAmp - (s.pose === "crawl" && !sliding ? 0.1 : kneeBend * 0.5);
    const walkLegR = -sw * legAmp - (s.pose === "crawl" && !sliding ? 0.1 : kneeBend * 0.5);
    this.legL.rotation.x = walkLegL * (1 - sm) + leadLeg * sm;
    this.legR.rotation.x = walkLegR * (1 - sm) + trailLeg * sm;
    this.kneeL.rotation.x = kneeBend * (1 - sm) + (0.22 + Math.max(0, -bal) * 0.14) * sm + Math.max(0, -sw) * legAmp * 0.8 * (1 - sm);
    this.kneeR.rotation.x = kneeBend * (1 - sm) + (0.68 + Math.max(0, bal) * 0.18) * sm + Math.max(0, sw) * legAmp * 0.8 * (1 - sm);
    // Lengan kiri mengimbangi ke belakang-atas, lengan kanan menggapai ke depan-bawah dengan ayunan halus
    const baseArmL = (-sw * armAmp) - armLift;
    const baseArmR = (sw * armAmp) - armLift;
    const slideArmL = 0.36 + bal * amp; // mengayun ke belakang menjaga titik berat
    const slideArmR = -0.68 - bal2 * amp; // menggapai ke depan menahan keseimbangan
    this.armL.rotation.x = baseArmL * (1 - sm) + slideArmL * sm;
    this.armR.rotation.x = baseArmR * (1 - sm) + slideArmR * sm;
    this.armL.rotation.z = (spreadRad + bal2 * 0.14) * sm + 0.24 * cm;
    this.armR.rotation.z = (-spreadRad * 0.85 + bal * 0.14) * sm - 0.24 * cm;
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
