// Pembangun mesh dekor lorong Level 2 (InstancedMesh pipa/flange/braket/katup/nampan + kabel melorot + graffiti + FX).
import * as THREE from "three";
import {
  type DecorConfig, DECOR_BUDGET as B, DECOR_COLORS as C, DECOR_LAYOUT_TUNE as L,
} from "../levels/decorTune";
import type { LevelData } from "../levels/LevelSchema";
import { DecorFX } from "./DecorFX";
import { buildDecalMesh, buildGraffitiAtlas } from "./DecorGraffiti";
import { buildDecorExclusions, type DecorPlacement, layoutDecor } from "./DecorLayout";
import { toonGradient } from "./ToonKit";

export class DecorBuilder {
  readonly group = new THREE.Group();
  readonly placements: DecorPlacement[];
  private fx: DecorFX;
  private atlas: THREE.CanvasTexture | null = null;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene, level: LevelData) {
    this.group.name = "lv2_decor";
    const cfg = level.decor as DecorConfig;
    const { exclusions, scanners } = buildDecorExclusions(level);
    this.placements = layoutDecor(cfg, level.bounds, exclusions, cfg.seed, scanners);

    const grad = toonGradient();
    const pipeMat = new THREE.MeshToonMaterial({ color: C.pipeBodyHex, gradientMap: grad });
    const darkMat = new THREE.MeshToonMaterial({ color: C.pipeDarkHex, gradientMap: grad });
    const midMat = new THREE.MeshToonMaterial({ color: C.metalMidHex, gradientMap: grad });
    const cableMat = new THREE.MeshBasicMaterial({ color: C.silhouetteHex });
    this.mats.push(pipeMat, darkMat, midMat, cableMat);

    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, L.pipeRadialSegs);
    const flangeGeo = new THREE.CylinderGeometry(1, 1, 1, L.pipeRadialSegs);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const valveGeo = new THREE.TorusGeometry(1, 0.22, 6, 12);
    this.geos.push(cylGeo, flangeGeo, boxGeo, valveGeo);

    const pipes = this.placements.filter((p) => p.kind === "pipeRun" || p.kind === "conduit");
    const flanges = this.placements.filter((p) => p.kind === "flange");
    const brackets = this.placements.filter((p) => p.kind === "bracket");
    const valves = this.placements.filter((p) => p.kind === "valve");
    const trays = this.placements.filter((p) => p.kind === "cableTray");
    const boxes = this.placements.filter((p) => p.kind === "junctionBox");

    this.addInstanced(cylGeo, pipeMat, pipes, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      if (p.variant === "riser") quat.identity();
      else quat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
      scl.set(p.r, p.w, p.r);
      m.compose(pos, quat, scl);
    });

    this.addInstanced(flangeGeo, midMat, flanges, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      quat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
      scl.set(p.r, p.w, p.r);
      m.compose(pos, quat, scl);
    });

    this.addInstanced(boxGeo, darkMat, brackets, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      quat.identity();
      scl.set(p.w, p.h, 0.34);
      m.compose(pos, quat, scl);
    });

    this.addInstanced(valveGeo, midMat, valves, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      quat.identity();
      scl.set(p.r, p.r, p.r);
      m.compose(pos, quat, scl);
    });

    this.addInstanced(boxGeo, darkMat, trays, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      quat.identity();
      scl.set(p.w, p.h, p.r);
      m.compose(pos, quat, scl);
    });

    this.addInstanced(boxGeo, midMat, boxes, (p, m, pos, quat, scl) => {
      pos.set(p.x, p.y, p.z);
      quat.identity();
      scl.set(p.w, p.h, p.r);
      m.compose(pos, quat, scl);
    });

    const cableMeshes: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }[] = [];
    for (const p of this.placements) {
      if (p.kind !== "cableSag" || this.group.children.length >= B.maxMeshes - 8) continue;
      const hw = p.w * 0.5;
      const pts = p.variant === "broken"
        ? [new THREE.Vector3(-hw, 0, 0), new THREE.Vector3(-hw * 0.4, -p.h * 0.8, 0), new THREE.Vector3(-hw * 0.15, -p.h * 1.45, 0)]
        : [new THREE.Vector3(-hw, 0, 0), new THREE.Vector3(0, -p.h, 0), new THREE.Vector3(hw, 0, 0)];
      const curve = new THREE.CatmullRomCurve3(pts);
      const tGeo = new THREE.TubeGeometry(curve, 8, p.r, 5, false);
      this.geos.push(tGeo);
      const mesh = new THREE.Mesh(tGeo, cableMat);
      mesh.position.set(p.x, p.y, p.z);
      this.group.add(mesh);
      cableMeshes.push({ mesh, baseX: p.x, baseY: p.y, baseZ: p.z, phase: p.phase });
    }

    this.atlas = buildGraffitiAtlas(cfg.seed);
    const decals = buildDecalMesh(this.placements, this.atlas);
    if (decals) this.group.add(decals);

    this.fx = new DecorFX(this.group, this.placements, cableMeshes);
    scene.add(this.group);
  }

  private addInstanced(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: readonly DecorPlacement[],
    fill: (p: DecorPlacement, m: THREE.Matrix4, pos: THREE.Vector3, quat: THREE.Quaternion, scl: THREE.Vector3) => void,
  ): void {
    if (items.length === 0 || this.group.children.length >= B.maxMeshes) return;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    items.forEach((p, i) => {
      fill(p, m, pos, quat, scl);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  update(timeSec: number, camX: number): void {
    this.fx.update(timeSec, camX);
  }

  dispose(): void {
    this.fx.dispose();
    this.group.traverse((o) => {
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        if (!this.geos.includes(im.geometry)) im.geometry.dispose();
        const mat = im.material as THREE.Material;
        if (!this.mats.includes(mat)) mat.dispose();
      }
    });
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.atlas?.dispose();
    this.group.removeFromParent();
  }
}
