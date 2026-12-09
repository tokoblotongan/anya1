// Pembangun prop visual Level 2 (didaftarkan lewat registerPropBuilder): pintu hidrolik, jeruji ventilasi, pelat, pilar.
import * as THREE from "three";
import { registerPropBuilder } from "./LevelLoader";
import type { LevelProp } from "./LevelSchema";
import { LV2_COLORS as C, LV2_PROP_TUNE as P, LV2_PUZZLE_TUNE as T } from "./level2Tune";
import { toon } from "../scenes/ToonKit";

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export function buildLv2Door(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const frameMat = toon(C.doorFrameHex, 0.35, C.edgeGlowHex);
  const slabMat = toon(C.doorBodyHex, 0.45, C.edgeGlowHex);
  const edgeMat = new THREE.MeshBasicMaterial({ color: C.edgeGlowHex });
  const doorH = T.doorSlideH;
  const topH = Math.max(P.frameSideW, p.h - doorH);

  g.add(box(P.frameSideW, p.h, P.wallDepthM, frameMat, P.frameSideW / 2, p.h / 2, P.wallZ));
  g.add(box(P.frameSideW, p.h, P.wallDepthM, frameMat, p.w - P.frameSideW / 2, p.h / 2, P.wallZ));
  g.add(box(p.w, topH, P.wallDepthM, frameMat, p.w / 2, doorH + topH / 2, P.wallZ));

  g.add(box(P.edgeStripW, p.h, P.edgeStripD, edgeMat, P.edgeStripW / 2, p.h / 2, P.edgeFrontZ));
  g.add(box(P.edgeStripW, p.h, P.edgeStripD, edgeMat, p.w - P.edgeStripW / 2, p.h / 2, P.edgeFrontZ));
  g.add(box(p.w, P.edgeStripW, P.edgeStripD, edgeMat, p.w / 2, doorH, P.edgeFrontZ));

  const slab = new THREE.Group();
  const slabW = p.w - P.slabInsetW;
  slab.add(box(slabW, doorH, P.slabDepthM, slabMat, p.w / 2, doorH / 2, P.slabZ));
  slab.add(box(P.edgeStripW, doorH, P.edgeStripD, edgeMat, P.slabInsetW / 2, doorH / 2, P.edgeFrontZ - P.edgeStripD));
  slab.add(box(P.edgeStripW, doorH, P.edgeStripD, edgeMat, p.w - P.slabInsetW / 2, doorH / 2, P.edgeFrontZ - P.edgeStripD));
  slab.add(box(slabW, P.edgeStripW, P.edgeStripD, edgeMat, p.w / 2, P.edgeStripW / 2, P.edgeFrontZ - P.edgeStripD));
  for (let y = P.ribStepY; y < doorH; y += P.ribStepY) {
    slab.add(box(slabW, P.ribH, P.slabDepthM + P.edgeStripD, frameMat, p.w / 2, y, P.slabZ));
  }
  g.add(slab);

  const statusMat = new THREE.MeshBasicMaterial({ color: C.doorClosedHex });
  g.add(box(P.beaconW, P.beaconH, P.beaconD, statusMat, -P.beaconW / 2, doorH + P.beaconH, P.beaconZ));
  g.add(box(P.beaconW, P.beaconH, P.beaconD, statusMat, p.w + P.beaconW / 2, doorH + P.beaconH, P.beaconZ));

  g.userData.slab = slab;
  g.userData.statusMat = statusMat;
  g.userData.slideH = doorH - P.slabInsetW;
  return g;
}

export function buildLv2Vent(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const wallMat = toon(C.ventSteelHex, 0.35, C.edgeGlowHex);
  const barMat = toon(C.ventBarsHex, 0.45, C.edgeGlowHex);
  const edgeMat = new THREE.MeshBasicMaterial({ color: C.edgeGlowHex });
  const gapH = p.crawlUnderClearance ?? T.smallGapHeightM;
  const grilleH = Math.max(P.frameSideW, T.doorSlideH - gapH);
  const ventTop = gapH + grilleH;
  const wallAboveH = Math.max(P.frameSideW, p.h - ventTop);

  g.add(box(p.w, wallAboveH, P.wallDepthM, wallMat, p.w / 2, ventTop + wallAboveH / 2, P.wallZ));
  g.add(box(P.frameSideW, grilleH, P.wallDepthM, wallMat, P.frameSideW / 2, gapH + grilleH / 2, P.wallZ));
  g.add(box(P.frameSideW, grilleH, P.wallDepthM, wallMat, p.w - P.frameSideW / 2, gapH + grilleH / 2, P.wallZ));

  g.add(box(p.w, P.edgeStripW, P.edgeStripD, edgeMat, p.w / 2, gapH, P.edgeFrontZ));
  g.add(box(p.w, P.edgeStripW, P.edgeStripD, edgeMat, p.w / 2, ventTop, P.edgeFrontZ));
  g.add(box(P.edgeStripW, p.h, P.edgeStripD, edgeMat, p.w - P.edgeStripW / 2, p.h / 2, P.edgeFrontZ));

  for (let x = P.ventBarsStepX; x < p.w - P.frameSideW; x += P.ventBarsStepX) {
    g.add(box(P.ventBarW, grilleH, P.ventBarD, barMat, x, gapH + grilleH / 2, P.ventFrontZ));
    g.add(box(P.edgeStripW / 2, grilleH, P.edgeStripD / 2, edgeMat, x, gapH + grilleH / 2, P.ventFrontZ + P.ventBarD / 2));
  }
  return g;
}

export function buildLv2Plate(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const baseMat = toon(C.plateBaseHex, 0.3, C.edgeGlowHex);
  const glowMat = new THREE.MeshBasicMaterial({ color: C.plateLineIdleHex });

  g.add(box(p.w + P.plateBasePadW, P.plateBaseH, P.plateBaseD, baseMat, p.w / 2, P.plateBaseH / 2, 0));
  const pad = new THREE.Group();
  pad.position.y = P.platePadBaseY;
  pad.add(box(p.w, P.platePadH, P.platePadD, toon(C.ventBarsHex, 0.45, C.edgeGlowHex), p.w / 2, 0, 0));
  pad.add(box(p.w - P.edgeStripW * 2, P.edgeStripW / 2, P.edgeStripD, glowMat, p.w / 2, P.platePadH / 2, P.platePadD / 2 - P.edgeStripD));
  pad.add(box(p.w - P.edgeStripW * 2, P.edgeStripW / 2, P.edgeStripD, glowMat, p.w / 2, P.platePadH / 2, -P.platePadD / 2 + P.edgeStripD));
  g.add(pad);

  g.userData.pad = pad;
  g.userData.glowMat = glowMat;
  g.userData.baseY = P.platePadBaseY;
  return g;
}

export function buildLv2Pillar(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const bodyMat = toon(C.wallFieldHex, 0.3, C.edgeGlowHex);
  const edgeMat = new THREE.MeshBasicMaterial({ color: C.edgeGlowHex });
  const w = p.w || P.pillarW;
  const h = p.h || P.pillarH;
  g.add(box(w, h, P.pillarD, bodyMat, w / 2, h / 2, P.pillarZ));
  g.add(box(P.edgeStripW, h, P.edgeStripD, edgeMat, w / 2, h / 2, P.pillarZ + P.pillarD / 2));
  return g;
}

let registered = false;
export function registerLv2PropBuilders(): void {
  if (registered) return;
  registered = true;
  registerPropBuilder("lv2_door", (p) => buildLv2Door(p));
  registerPropBuilder("lv2_vent", (p) => buildLv2Vent(p));
  registerPropBuilder("lv2_plate", (p) => buildLv2Plate(p));
  registerPropBuilder("lv2_pillar", (p) => buildLv2Pillar(p));
}
