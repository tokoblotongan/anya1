// Pembangun prop visual Level 2 (didaftarkan lewat registerPropBuilder): pintu hidrolik, jeruji ventilasi, pelat lantai.
import * as THREE from "three";
import { registerPropBuilder } from "./LevelLoader";
import type { LevelProp } from "./LevelSchema";
import { LV2_COLORS as C, LV2_PUZZLE_TUNE as T } from "./level2Tune";
import { toon } from "../scenes/ToonKit";

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export function buildLv2Door(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const frameMat = toon(C.doorFrameHex, 0.25);
  const slabMat = toon(C.doorBodyHex, 0.4);
  const doorH = T.doorSlideH;
  const topH = Math.max(0.2, p.h - doorH);

  // Bingkai pintu dan sekat atas penuh
  g.add(box(0.14, p.h, 2.4, frameMat, 0.07, p.h / 2, -0.2));
  g.add(box(0.14, p.h, 2.4, frameMat, p.w - 0.07, p.h / 2, -0.2));
  g.add(box(p.w, topH, 2.4, frameMat, p.w / 2, doorH + topH / 2, -0.2));

  // Daun pintu baja gelap yang bergeser ke atas saat terbuka
  const slab = new THREE.Group();
  slab.add(box(p.w - 0.16, doorH, 1.9, slabMat, p.w / 2, doorH / 2, -0.1));
  for (let y = 0.45; y < doorH; y += 0.55) {
    slab.add(box(p.w - 0.12, 0.05, 1.94, frameMat, p.w / 2, y, -0.1));
  }
  g.add(slab);

  // Lampu status bahan menyala biasa (tanpa lampu dinamis)
  const statusMat = new THREE.MeshBasicMaterial({ color: C.doorClosedHex });
  const beaconL = box(0.08, 0.22, 0.14, statusMat, -0.04, doorH + 0.22, 0.92);
  const beaconR = box(0.08, 0.22, 0.14, statusMat, p.w + 0.04, doorH + 0.22, 0.92);
  g.add(beaconL, beaconR);

  g.userData.slab = slab;
  g.userData.statusMat = statusMat;
  g.userData.slideH = doorH - 0.15;
  return g;
}

export function buildLv2Vent(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const steelMat = toon(C.ventSteelHex, 0.25);
  const barMat = toon(C.ventBarsHex, 0.35);
  const gapH = p.crawlUnderClearance ?? T.smallGapHeightM;
  const upperH = Math.max(0.2, p.h - gapH);
  const ventTop = gapH + 1.05;
  const wallAboveH = Math.max(0.2, p.h - ventTop);

  // Dinding atas di atas bukaan ventilasi + bingkai jeruji di area belakang koridor
  g.add(box(p.w, wallAboveH, 1.8, steelMat, p.w / 2, ventTop + wallAboveH / 2, -1.55));
  g.add(box(p.w, 0.08, 1.8, barMat, p.w / 2, gapH + 0.04, -1.55));
  g.add(box(p.w, 0.08, 1.8, barMat, p.w / 2, ventTop - 0.04, -1.55));

  // Kisi jeruji vertikal (di atas celah 0,42 m)
  const grilleH = Math.max(0.2, Math.min(upperH, ventTop - gapH));
  for (let x = 0.12; x < p.w - 0.06; x += 0.18) {
    g.add(box(0.04, grilleH, 0.08, barMat, x, gapH + grilleH / 2, -0.72));
  }
  // Penopang tepi di z belakang agar celah bawah 0,42 m tampak jelas untuk Boku
  g.add(box(0.08, gapH, 1.6, steelMat, p.w - 0.04, gapH / 2, -1.55));
  return g;
}

export function buildLv2Plate(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const baseMat = toon(C.plateBaseHex, 0.3);
  const glowMat = new THREE.MeshBasicMaterial({ color: C.plateLineIdleHex });

  g.add(box(p.w + 0.14, 0.04, 1.4, baseMat, p.w / 2, 0.02, 0));
  const pad = new THREE.Group();
  const padY = 0.055;
  pad.position.y = padY;
  pad.add(box(p.w, 0.045, 1.2, toon(C.ventBarsHex, 0.45), p.w / 2, 0, 0));
  pad.add(box(p.w - 0.08, 0.015, 0.08, glowMat, p.w / 2, 0.026, 0.56));
  pad.add(box(p.w - 0.08, 0.015, 0.08, glowMat, p.w / 2, 0.026, -0.56));
  g.add(pad);

  g.userData.pad = pad;
  g.userData.glowMat = glowMat;
  g.userData.baseY = padY;
  return g;
}

let registered = false;
export function registerLv2PropBuilders(): void {
  if (registered) return;
  registered = true;
  registerPropBuilder("lv2_door", (p) => buildLv2Door(p));
  registerPropBuilder("lv2_vent", (p) => buildLv2Vent(p));
  registerPropBuilder("lv2_plate", (p) => buildLv2Plate(p));
}
