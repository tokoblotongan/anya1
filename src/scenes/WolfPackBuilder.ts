// Pembuat mesh kawanan anjing serigala pemburu (wolf-hound bertaring putih tajam & mata merah redup).
import * as THREE from "three";
import { toon } from "./ToonKit";

export type WolfRig = {
  root: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Mesh[];
  ripples: THREE.Mesh[];
  x: number;
  z: number;
  offsetX: number;
  offsetZ: number;
  phase: number;
  barkPulse: number;
};

export function createWolfRig(rimHex: string, idx: number, homeX: number, homeZ: number): WolfRig {
  const furMat = toon("#0A1118", 0.72, rimHex);
  const maneMat = toon("#121D28", 0.85, rimHex);
  const fangMat = new THREE.MeshBasicMaterial({ color: "#F2FAFF" });
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#FF3B30" });

  const root = new THREE.Group();
  const offX = (idx - 1) * 1.15;
  const offZ = (idx % 2 === 0 ? -0.32 : 0.28);
  root.position.set(homeX + offX, 0, homeZ + offZ);
  root.scale.setScalar(0.95 + idx * 0.06);

  // Tubuh ramping berotot + tengkuk berbulu tebal khas serigala
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.54, 4, 8), furMat);
  torso.rotation.z = Math.PI / 2;
  torso.position.y = 0.56;
  const ruff = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 8), maneMat);
  ruff.rotation.z = -Math.PI / 2;
  ruff.position.set(0.24, 0.6, 0);
  const tail = new THREE.Group();
  tail.position.set(-0.38, 0.62, 0);
  const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.44, 6), maneMat);
  tailMesh.position.set(-0.14, -0.14, 0);
  tailMesh.rotation.z = -0.65;
  tail.add(tailMesh);

  // Kepala serigala: moncong panjang, telinga tegak lancip, mata merah menyala redup, taring putih tajam
  const head = new THREE.Group();
  head.position.set(0.4, 0.75, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.19), furMat);
  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.085, 0.12), furMat);
  upperSnout.position.set(0.2, 0.01, 0);
  for (const sz of [-0.058, 0.058]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.17, 4), furMat);
    ear.position.set(-0.03, 0.16, sz);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), eyeMat);
    eye.position.set(0.11, 0.045, sz * 1.15);
    const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.055, 4), fangMat);
    upperFang.rotation.x = Math.PI;
    upperFang.position.set(0.27, -0.045, sz * 0.75);
    head.add(ear, eye, upperFang);
  }

  // Rahang bawah bergerak membuka saat menggonggong & memamerkan taring bawah
  const jaw = new THREE.Group();
  jaw.position.set(0.1, -0.045, 0);
  const lowerSnout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.095), furMat);
  lowerSnout.position.set(0.09, 0, 0);
  jaw.add(lowerSnout);
  for (const sz of [-0.038, 0.038]) {
    const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.048, 4), fangMat);
    lowerFang.position.set(0.16, 0.038, sz);
    jaw.add(lowerFang);
  }
  head.add(skull, upperSnout, jaw);

  const legs: THREE.Mesh[] = [];
  const legGeo = new THREE.BoxGeometry(0.07, 0.45, 0.07);
  for (const [lx, lz] of [[0.24, 0.09], [0.24, -0.09], [-0.25, 0.09], [-0.25, -0.09]]) {
    const leg = new THREE.Mesh(legGeo, furMat);
    leg.position.set(lx, 0.225, lz);
    legs.push(leg);
    root.add(leg);
  }

  const ripples: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 18, 1, -0.7, 1.4),
      new THREE.MeshBasicMaterial({ color: "#CBEAF8", transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.position.set(0.36, 0.02, 0);
    head.add(ring);
    ripples.push(ring);
  }

  root.add(torso, ruff, tail, head);
  return { root, head, jaw, tail, legs, ripples, x: homeX + offX, z: homeZ + offZ, offsetX: offX, offsetZ: offZ, phase: idx * 1.9, barkPulse: 0 };
}
