// Pembangun geometri lorong servis Level 2 + sinkron visual pintu, pelat tekanan, dan pose Anya/Boku.
import * as THREE from "three";
import type { LoadedLevel } from "../levels/LevelLoader";
import { BOKU_TUNE, LV2_COLORS, LV2_PUZZLE_TUNE } from "../levels/level2Tune";
import type { Level2Puzzles } from "./Level2Puzzles";
import { toon } from "./ToonKit";

const PIPE_HEX = "#162838";
const NEON_RIM_HEX = "#3D9E90";

export function buildLevel2Tunnel(scene: THREE.Scene, minX: number, maxX: number): void {
  const len = maxX - minX + 4;
  const midX = (minX + maxX) / 2;

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(len, 6.4, 0.3),
    toon("#0A131C", 0.15, "#233B52"),
  );
  backWall.position.set(midX, 3.1, -3.2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const pilMat = toon("#070F17", 0.2, "#233B52");
  const pipeMat = toon(PIPE_HEX, 0.35, NEON_RIM_HEX);
  const pilGeo = new THREE.BoxGeometry(0.42, 5.6, 0.45);
  const pipeGeo = new THREE.BoxGeometry(len, 0.08, 0.1);

  const p1 = new THREE.Mesh(pipeGeo, pipeMat);
  p1.position.set(midX, 3.8, -2.95);
  const p2 = new THREE.Mesh(pipeGeo, pipeMat);
  p2.position.set(midX, 4.15, -2.95);
  scene.add(p1, p2);

  for (let x = 2; x <= maxX; x += 10) {
    const pil = new THREE.Mesh(pilGeo, pilMat);
    pil.position.set(x, 2.8, -2.92);
    scene.add(pil);
  }
}

export function initLevel2Renderer(host: HTMLElement, maxPixelRatio: number): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  r.setPixelRatio(Math.min(devicePixelRatio, maxPixelRatio));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.1;
  host.appendChild(r.domElement);
  return r;
}

export function buildLevel2AnyaPose(
  p: { x: number; y: number; vx: number; vy: number; facing: 1 | -1; pose: "stand" | "crouch" | "crawl"; grounded: boolean; sliding: boolean; pushing: boolean; climb: unknown; frozen: number },
  camX: number, camZ: number, fog: THREE.FogExp2 | null, fogK: number,
) {
  return {
    x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, pose: p.pose, grounded: p.grounded,
    sliding: p.sliding, pushing: p.pushing, climbing: !!p.climb, frozen: p.frozen > 0,
    groundSlope: 0, groundY: 0, playerZ: 0, camX, camZ,
    flashHit: 0.15, lightDirX: -0.35, lightDirY: 0.93,
    fogColor: fog?.color, fogDensity: fog?.density ?? 0, fogK,
  };
}

export function syncLevel2Puzzles(loaded: LoadedLevel, puzzles: Level2Puzzles): void {
  for (const d of puzzles.doors) {
    const o = loaded.doors.get(d.def.id);
    if (!o) continue;
    const slab = o.userData.slab as THREE.Object3D | undefined;
    const statusMat = o.userData.statusMat as THREE.MeshBasicMaterial | undefined;
    const slideH = (o.userData.slideH as number | undefined) ?? LV2_PUZZLE_TUNE.doorSlideH;
    if (slab) slab.position.y = d.open * slideH;
    if (statusMat) statusMat.color.set(puzzles.isDoorSolid(d) ? LV2_COLORS.doorClosedHex : LV2_COLORS.doorOpenHex);
  }
  for (const pl of puzzles.plates) {
    const o = loaded.plates.get(pl.def.id);
    if (!o) continue;
    const pad = o.userData.pad as THREE.Object3D | undefined;
    const glowMat = o.userData.glowMat as THREE.MeshBasicMaterial | undefined;
    const baseY = (o.userData.baseY as number | undefined) ?? 0.055;
    if (pad) pad.position.y = baseY - (pl.pressed ? LV2_PUZZLE_TUNE.plateDepressY : 0);
    if (glowMat) glowMat.color.set(pl.pressed ? LV2_COLORS.plateLineActiveHex : LV2_COLORS.plateLineIdleHex);
  }
}

export function bokuVentZ(loaded: LoadedLevel, puzzles: Level2Puzzles, bx: number): number {
  const gaps = loaded.data.smallGaps ?? [];
  for (const g of gaps) {
    const x0 = (g.wallX0 ?? g.x) - 0.3;
    const x1 = (g.wallX1 ?? (g.x + g.w)) + 0.3;
    if (bx >= x0 && bx <= x1) {
      const door = g.doorId ? puzzles.doors.find((d) => d.def.id === g.doorId) : undefined;
      if (!door || puzzles.isDoorSolid(door)) return BOKU_TUNE.ventPassZ;
    }
  }
  return BOKU_TUNE.normalZ;
}

export function syncLevel2Blobs(
  anyaBlob: THREE.Mesh, bokuBlob: THREE.Mesh, visible: boolean,
  px: number, py: number, crawl: boolean, bx: number, by: number, bz: number,
  anyaSize: readonly [number, number], jumpFadeM: number, jumpShrink: number,
): void {
  const k = Math.min(1, Math.max(0, py) / jumpFadeM);
  const bw = anyaSize[0] * (crawl ? 1.6 : 1) * (1 - k * jumpShrink);
  anyaBlob.visible = bokuBlob.visible = visible;
  anyaBlob.scale.set(bw, 1, anyaSize[1] * (1 - k * jumpShrink));
  anyaBlob.position.set(px, 0.02, 0.05);
  bokuBlob.position.set(bx, by + 0.02, bz + 0.05);
}

