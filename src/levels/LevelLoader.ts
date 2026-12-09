// Mesin pembuat geometri level dari JSON → Three.js Group + pegangan objek dinamis.
import * as THREE from "three";
import type { LevelData, LevelProp } from "./LevelSchema";
import { assertLevelData } from "./LevelSchema";
import { buildGroundContour } from "./GroundContour";
import { RENDER_TUNE } from "./levelConfig";
import { buildMudWalls } from "./MudWalls";
import { POLISH_TUNE } from "./polishTune";
import {
  type BuildCtx, buildBarrels, buildCages, buildCrateStack, buildFenceGap, buildFootprints,
  buildPosterPost, buildPushCrate, buildSackPile, buildTower, buildTruck,
} from "./PropBuilders";
import {
  buildBunker, buildDrain, buildGate, buildLampPole, buildPlatform, buildPuddles,
  buildQuarantineCage, buildWarehouse, buildWater,
} from "./PropBuildersIndoor";
import { createTerrainSampler, type TerrainSampler } from "./Terrain";
import { buildTerrainStrip } from "./TerrainMesh";
import { TERRAIN_TUNE } from "./terrainTune";
import { buildGroundTexture } from "../scenes/GroundSurface";
import { decoratePlatform, decorateProp } from "../scenes/PropDecor";
import { setShadows, tagPlatform, tagProp } from "../scenes/ShadowKit";

export type LoadedLevel = {
  data: LevelData;
  root: THREE.Group;
  crates: Map<string, THREE.Object3D>;
  doors: Map<string, THREE.Object3D>;
  plates: Map<string, THREE.Object3D>;
  gate: THREE.Object3D | null;
  cageDoor: THREE.Object3D | null;
  /** Posisi kepala lampu sorot (dunia) per id searchlight. */
  lampHeads: Map<string, THREE.Vector3>;
  /** Jumlah vertex baru yang ditambahkan oleh strip medan 6B (0 saat enabled=false). */
  terrainVertexCount: number;
};

export type PropBuilder = (
  p: LevelProp, ctx: BuildCtx, skip: [number, number][], terrain: TerrainSampler,
) => THREE.Object3D | null;
export type LoadLevelOptions = {
  builders?: ReadonlyMap<string, PropBuilder> | Record<string, PropBuilder>;
};

const TOWER_LAMP_Z = -2.9;
const customBuilders = new Map<string, PropBuilder>();

/** Daftarkan pembangun prop khusus (mis. untuk Level 2) tanpa mengubah 14 pembangun bawaan. */
export function registerPropBuilder(kind: string, fn: PropBuilder): void {
  customBuilders.set(kind, fn);
}

export function loadLevel(raw: unknown, opts?: LoadLevelOptions): LoadedLevel {
  const data = assertLevelData(raw as LevelData);
  const root = new THREE.Group();
  root.name = `level:${data.id}`;
  const ctx: BuildCtx = { palette: data.look.palette };
  const terrain = createTerrainSampler(data);
  const out: LoadedLevel = {
    data, root, crates: new Map(), doors: new Map(), plates: new Map(), gate: null, cageDoor: null, lampHeads: new Map(), terrainVertexCount: 0,
  };

  const baseGroundTex = buildGroundTexture();
  let groundIdx = 0;
  const s1 = data.segments.find((s) => s.id === (data.terrain?.segmentId ?? "s1"));
  const useTerrainMesh = TERRAIN_TUNE.enabled && !!data.terrain && !!s1;

  for (const pl of data.platforms) {
    if (pl.kind === "ground" && useTerrainMesh && s1 && pl.x < s1.x1 && pl.x + pl.w > s1.x0) {
      // Potong g1 menjadi bagian datar di kiri (<s1.x0), strip beralur di s1 (s1.x0..s1.x1), dan bagian datar di kanan (>s1.x1)
      const slices: { x0: number; x1: number; curved: boolean }[] = [];
      if (pl.x < s1.x0) slices.push({ x0: pl.x, x1: s1.x0, curved: false });
      slices.push({ x0: Math.max(pl.x, s1.x0), x1: Math.min(pl.x + pl.w, s1.x1), curved: true });
      if (pl.x + pl.w > s1.x1) slices.push({ x0: s1.x1, x1: pl.x + pl.w, curved: false });

      for (const sl of slices) {
        const w = sl.x1 - sl.x0;
        if (w <= 1e-4) continue;
        const tex = groundIdx++ === 0 ? baseGroundTex : baseGroundTex.clone();
        tex.needsUpdate = true;
        const tileM = POLISH_TUNE.groundTexture.tileSizeM;
        tex.repeat.set(w / tileM, RENDER_TUNE.groundDepthM / tileM);
        const groundMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: tex });
        if (sl.curved) {
          const built = buildTerrainStrip(sl.x0, sl.x1, pl.h, terrain, groundMat);
          out.terrainVertexCount += built.vertexCount;
          tagPlatform(built.mesh, pl.kind);
          root.add(built.mesh);
        } else {
          const sub = { ...pl, id: `${pl.id}_${sl.x0}`, x: sl.x0, w };
          const o = buildPlatform(sub, data.look.palette.playGroundHex);
          o.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const prev = child.material as THREE.MeshToonMaterial;
              prev.map?.dispose();
              prev.dispose();
              child.material = groundMat;
            }
          });
          tagPlatform(o, pl.kind);
          o.position.x += sub.x;
          o.position.y += sub.y;
          root.add(o);
        }
      }
      continue;
    }

    const o = buildPlatform(pl, data.look.palette.playGroundHex);
    if (pl.kind === "ground") {
      const tex = groundIdx++ === 0 ? baseGroundTex : baseGroundTex.clone();
      tex.needsUpdate = true;
      const tileM = POLISH_TUNE.groundTexture.tileSizeM;
      tex.repeat.set(pl.w / tileM, RENDER_TUNE.groundDepthM / tileM);
      const groundMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: tex });
      o.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const prev = child.material as THREE.MeshToonMaterial;
          prev.map?.dispose();
          prev.dispose();
          child.material = groundMat;
        }
      });
    }
    tagPlatform(o, pl.kind); // tanah menerima; atap/catwalk melempar dan menerima
    decoratePlatform(o, pl); // AO di kaki dinding atap
    const gyPl = TERRAIN_TUNE.enabled && pl.kind !== "ground" ? terrain.groundY(pl.x + pl.w / 2) : 0;
    o.position.x += pl.x; // builder memakai koordinat lokal dari sudut kiri-bawah
    o.position.y += pl.y + gyPl;
    root.add(o);
  }
  for (const h of data.hazards) {
    const o = buildWater(h);
    o.position.x = h.x;
    root.add(o);
  }
  root.add(buildMudWalls(data));
  const holes: [number, number][] = data.hazards.map((h) => [h.x, h.x + h.w]);
  for (const pl of data.platforms) {
    if (pl.kind !== "ground") continue;
    const contour = buildGroundContour(pl, holes.concat(solidRanges(data)), terrain);
    setShadows(contour, false, true);
    root.add(contour);
  }
  if ((data.weather?.puddles ?? data.weather?.rain ?? true) !== false) {
    root.add(buildPuddles(data.bounds.minX + 2, data.bounds.maxX - 4, holes.concat(solidRanges(data)), terrain));
  }

  const fence = data.props.find((p) => p.kind === "fence_gap");
  const extra = opts?.builders;
  for (const p of data.props) {
    const fn = extra instanceof Map ? extra.get(p.kind) : extra && !(extra instanceof Map) ? (extra as Record<string, PropBuilder>)[p.kind] : undefined;
    const skip = holes.concat(fence ? [[fence.x - 0.6, fence.x + 0.9]] : []);
    const o = fn ? fn(p, ctx, skip, terrain) : customBuilders.get(p.kind)?.(p, ctx, skip, terrain) ?? buildProp(p, ctx, skip, terrain);
    if (!o) continue;
    tagProp(o, p.kind); // sebelum dekor, supaya blob/AO (material basic) tidak ikut ditandai
    decorateProp(o, p);
    const pxCenter = p.x + p.w / 2;
    const isInteractiveOrFlat =
      terrain.isFlat(pxCenter) ||
      p.kind === "fence_gap" ||
      p.kind === "gate" ||
      p.kind === "quarantine_cage" ||
      p.kind === "footprints" ||
      !!p.pushable ||
      p.interactable !== undefined;
    const followK = isInteractiveOrFlat ? 1 : TERRAIN_TUNE.propFollowK;
    const gyProp = TERRAIN_TUNE.enabled && p.y === 0 ? terrain.groundY(pxCenter) * followK : 0;
    o.position.set(p.x, p.y + gyProp, 0);
    root.add(o);
    if (p.pushable) out.crates.set(p.id, o);
    if (p.kind === "gate") out.gate = o;
    if (p.kind === "quarantine_cage") out.cageDoor = o.userData.door ?? null;
    if (p.kind === "tower") {
      for (const l of data.searchlights) {
        if (l.pivot.x >= p.x - 1 && l.pivot.x <= p.x + p.w + 1) out.lampHeads.set(l.id, new THREE.Vector3(l.pivot.x, l.pivot.y, TOWER_LAMP_Z));
      }
    }
  }
  // sorot tanpa menara → tiang lampu
  for (const l of data.searchlights) {
    if (out.lampHeads.has(l.id)) continue;
    const pole = buildLampPole(0, l.pivot.y);
    setShadows(pole, true, false);
    pole.position.x = l.pivot.x;
    root.add(pole);
    out.lampHeads.set(l.id, new THREE.Vector3(l.pivot.x, l.pivot.y, -2.6));
  }
  const getBuilder = (kind: string) =>
    (extra instanceof Map ? extra.get(kind) : extra ? (extra as Record<string, PropBuilder>)[kind] : undefined) ?? customBuilders.get(kind);
  for (const d of data.doors ?? []) {
    const o = getBuilder("lv2_door")?.({ id: d.id, kind: "lv2_door", x: d.x, y: d.y, w: d.w, h: d.h }, ctx, holes, terrain);
    if (o) { o.position.set(d.x, d.y, 0); root.add(o); out.doors.set(d.id, o); }
  }
  for (const v of data.smallGaps ?? []) {
    const o = getBuilder("lv2_vent")?.({ id: v.id, kind: "lv2_vent", x: v.x, y: v.y, w: v.w, h: v.wallH ?? 5.5, crawlUnderClearance: v.h }, ctx, holes, terrain);
    if (o) { o.position.set(v.x, v.y, 0); root.add(o); }
  }
  for (const pl of data.pressurePlates ?? []) {
    const o = getBuilder("lv2_plate")?.({ id: pl.id, kind: "lv2_plate", x: pl.x, y: pl.y, w: pl.w ?? 1, h: 0.1 }, ctx, holes, terrain);
    if (o) { o.position.set(pl.x, pl.y, 0); root.add(o); out.plates.set(pl.id, o); }
  }
  return out;
}

function buildProp(p: LevelProp, ctx: BuildCtx, skip: [number, number][], terrain: TerrainSampler): THREE.Object3D | null {
  switch (p.kind) {
    case "poster_post": return buildPosterPost(p);
    case "fence_gap": return buildFenceGap(p);
    case "footprints": return buildFootprints(p, skip, terrain);
    case "cages": return buildCages(p);
    case "barrel": return buildBarrels(p);
    case "sack_pile": return buildSackPile(p);
    case "crate": return p.pushable ? buildPushCrate(p) : buildCrateStack(p);
    case "truck": return buildTruck(p, ctx);
    case "tower": return buildTower(p);
    case "warehouse": return buildWarehouse(p);
    case "quarantine_cage": return buildQuarantineCage(p);
    case "drain": return buildDrain(p);
    case "gate": return buildGate(p);
    case "bunker": return buildBunker(p);
    default: return null;
  }
}

/** Rentang x yang tertutup bangunan (hindari genangan di dalam/di bawahnya). */
function solidRanges(d: LevelData): [number, number][] {
  return d.props
    .filter((p) => ["truck", "warehouse", "bunker", "quarantine_cage"].includes(p.kind))
    .map((p) => [p.x, p.x + p.w] as [number, number])
    .concat(d.platforms.filter((p) => p.kind === "roof").map((p) => [p.x, p.x + p.w] as [number, number]));
}
