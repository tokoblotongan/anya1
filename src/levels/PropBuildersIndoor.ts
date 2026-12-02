// Pembuat mesh untuk gudang karantina, gerbang terowongan, platform, dan parit.
import * as THREE from "three";
import type { LevelHazard, LevelPlatform, LevelProp } from "./LevelSchema";
import { PROP_COLORS as C, RENDER_TUNE } from "./levelConfig";
import { LIGHT_COLORS as LC } from "./lightTune";
import { floorWash, halo } from "../scenes/GlowKit";
import { groundTexture, toon } from "../scenes/ToonKit";
import { box, cyl, wireCage } from "./PropBuilders";

const FRONT_Z = 5; // tepi depan lantai; sisanya membentang ke belakang
const midZ = FRONT_Z - RENDER_TUNE.groundDepthM / 2;

export function buildPlatform(pl: LevelPlatform, groundHex: string): THREE.Object3D {
  if (pl.kind === "ground") {
    const t = groundTexture(groundHex);
    t.repeat.set(pl.w / 4, RENDER_TUNE.groundDepthM / 5);
    const m = new THREE.Mesh(new THREE.BoxGeometry(pl.w, pl.h, RENDER_TUNE.groundDepthM), new THREE.MeshToonMaterial({ map: t, color: "#9AB0C0" }));
    m.position.set(pl.w / 2, pl.h / 2, midZ);
    return m;
  }
  if (pl.kind === "roof") {
    const g = new THREE.Group();
    const wall = toon(C.concrete, 0.35);
    g.add(box(pl.w, pl.h, 3.6, wall, pl.w / 2, pl.h / 2, -0.6));
    for (let x = 0.6; x < pl.w; x += 0.6) g.add(box(0.05, pl.h - 0.2, 0.02, toon("#132030"), x, pl.h / 2, 1.21));
    g.add(box(pl.w + 0.2, 0.14, 3.8, toon("#2B3A48", 0.6), pl.w / 2, pl.h - 0.07, -0.6)); // lis atap
    g.add(box(0.9, 0.5, 0.7, toon("#1E2B37"), pl.w * 0.55, pl.h + 0.25, -1.6)); // kotak AC
    return g;
  }
  // catwalk penjaga + pagar pegangan
  const g = new THREE.Group();
  const steel = toon("#1C2833", 0.5);
  g.add(box(pl.w, pl.h, 1.1, steel, pl.w / 2, pl.h / 2, -0.6));
  for (let x = 0; x <= pl.w; x += 2) g.add(cyl(0.03, 1.0, steel, x, pl.h + 0.5, -0.06, 5));
  g.add(box(pl.w, 0.05, 0.05, steel, pl.w / 2, pl.h + 1.0, -0.06), box(pl.w, 0.04, 0.04, steel, pl.w / 2, pl.h + 0.5, -0.06));
  for (let x = 1; x < pl.w; x += 5) g.add(box(0.08, 6.5 - pl.y, 0.08, steel, x, (6.5 - pl.y) / 2 + pl.h, -0.6)); // gantungan
  return g;
}

export function buildWater(h: LevelHazard): THREE.Object3D {
  const g = new THREE.Group();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(h.w, RENDER_TUNE.groundDepthM),
    new THREE.MeshPhongMaterial({ color: "#0B1824", specular: "#5E819D", shininess: 90, emissive: "#050C14" }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(h.w / 2, -h.depth, midZ);
  g.add(water);
  return g;
}

/** Genangan air di tanah yang memantulkan cahaya sorot. */
export function buildPuddles(fromX: number, toX: number, avoid: [number, number][]): THREE.Object3D {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({ color: "#0A141D", specular: "#9FC4DD", shininess: 120, transparent: true, opacity: 0.9 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = fromX; x < toX; x += 2.5 + rnd() * 4) {
    if (avoid.some(([a, b]) => x > a - 1 && x < b + 1)) continue;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.5 + rnd() * 0.9, 16), mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(1.6 + rnd(), 0.5 + rnd() * 0.4, 1);
    m.position.set(x, 0.008, 0.3 + rnd() * 2.2);
    g.add(m);
  }
  return g;
}

export function buildWarehouse(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const wall = toon("#132232", 0.2);
  const dark = toon("#0C1722");
  g.add(box(p.w, p.h, 0.3, wall, p.w / 2, p.h / 2, -3.6)); // dinding belakang
  for (let x = 0; x <= p.w; x += 4) g.add(box(0.35, p.h, 0.4, dark, x, p.h / 2, -3.3)); // pilar
  g.add(box(p.w + 0.4, 0.35, 5.2, toon("#0F1B27", 0.3), p.w / 2, p.h + 0.17, -1.0)); // atap
  // dinding kiri di atas celah masuk (Anya masuk dari atap gudang samping)
  g.add(box(0.35, p.h - 4.6, 4.8, wall, 0, 4.6 + (p.h - 4.6) / 2, -1.2));
  // dinding kanan dengan pintu keluar
  g.add(box(0.35, p.h, 2.4, wall, p.w, p.h / 2, -2.4), box(0.35, p.h - 2.7, 2.4, wall, p.w, 2.7 + (p.h - 2.7) / 2, 0));
  // rak kandang hewan lain di belakang: bukti penculikan massal (mata berkilau)
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#B9F0FF" });
  for (let i = 0; i < 7; i++) for (let r = 0; r < 2; r++) {
    const cx = 2 + i * 2.6, cy = 0.45 + r * 0.95;
    const c = wireCage(0.9, 0.8, 0.8, "#4F6475");
    c.position.set(cx, cy, -2.6);
    g.add(c);
    if ((i + r) % 3 !== 1) for (const dx of [-0.06, 0.06]) g.add(box(0.035, 0.035, 0.02, eyeMat, cx + dx + (i % 2) * 0.15, cy - 0.12, -2.2));
  }
  // lampu neon redup di plafon: emissive + halo + bias cahaya lantai (tanpa PointLight)
  const neon = new THREE.MeshBasicMaterial({ color: C.fluorescent });
  for (const x of [5, 13, 20]) {
    g.add(box(1.4, 0.06, 0.18, neon, x, p.h - 0.5, -1.4));
    const h = halo(LC.warehouseNeon, 3.4, 1.7, 0.55);
    h.position.set(x, p.h - 0.7, -1.2);
    const w = floorWash(LC.warehouseNeon, 5.5, 3.6, 0.26);
    w.position.set(x, 0.03, -1.0);
    g.add(h, w);
  }
  return g;
}

/** Kandang karantina berisi anjing; pintu berengsel di userData.door. */
export function buildQuarantineCage(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const cage = wireCage(p.w, p.h, 1.0, "#89A3B6");
  cage.position.set(p.w / 2, p.h / 2, -0.4);
  g.add(cage, box(p.w + 0.1, 0.06, 1.1, toon(C.metal), p.w / 2, 0.03, -0.4));
  const hinge = new THREE.Group();
  hinge.position.set(0, 0, 0.1);
  const door = wireCage(p.w * 0.95, p.h * 0.95, 0.02, "#A9C3D6");
  door.position.set(p.w * 0.475, p.h * 0.475, 0);
  hinge.add(door);
  g.add(hinge);
  g.userData.door = hinge;
  // lampu sangkar: halo + bias lantai (tanpa PointLight)
  const h = halo(LC.cageLamp, 1.8, 1.8, 0.5);
  h.position.set(p.w / 2, p.h + 1.2, 0.4);
  const w = floorWash(LC.cageLamp, 3, 2, 0.22);
  w.position.set(p.w / 2, 0.03, -0.2);
  g.add(h, w);
  return g;
}

export function buildDrain(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.8, 18, 1, true), toon(C.concrete, 0.5));
  pipe.material.side = THREE.DoubleSide;
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(p.w / 2, 0.55, -0.5);
  g.add(pipe);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.08, 6, 18), toon("#24323F", 0.6));
  lip.position.set(p.w / 2, 0.55, 0.9);
  g.add(lip, box(p.w + 0.6, 0.45, 0.8, toon("#1A2530", 0.3), p.w / 2, 0.22, 1.0));
  return g;
}

/** Gerbang baja hidrolik bersimbol akustik; userData.slab digeser naik/turun. */
export function buildGate(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const slab = new THREE.Group();
  slab.add(box(p.w, p.h, 2.6, toon("#22303C", 0.6), p.w / 2, p.h / 2, -0.4));
  for (let y = 0.4; y < p.h; y += 0.5) slab.add(box(p.w + 0.02, 0.04, 2.62, toon("#151F28"), p.w / 2, y, -0.4));
  const sym = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 20), new THREE.MeshBasicMaterial({ color: "#6FE3FF", side: THREE.DoubleSide }));
  sym.rotation.y = -Math.PI / 2;
  sym.position.set(-0.02, 1.25, 0.6);
  const sym2 = sym.clone();
  sym2.scale.setScalar(0.45);
  slab.add(sym, sym2);
  g.add(slab);
  g.userData.slab = slab;
  g.userData.symbol = sym;
  return g;
}

export function buildBunker(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const conc = toon("#1A2938", 0.4);
  const gx = 0.6; // gerbang di dalam bingkai
  g.add(box(1.4, p.h + 1.6, 1.0, conc, gx, (p.h + 1.6) / 2, -2.4)); // pilar bingkai belakang
  g.add(box(1.4, 1.4, 4.6, conc, gx, p.h + 0.7, -0.6)); // ambang atas
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.45, 8, 24, Math.PI), conc);
  arch.rotation.y = Math.PI / 2;
  arch.position.set(gx - 0.2, 0.6, -1.4);
  g.add(arch);
  g.add(box(p.w, 0.4, 4.6, toon("#121E2A"), p.w / 2 + 0.5, p.h + 0.2, -1.0)); // plafon terowongan
  g.add(box(p.w, p.h, 0.3, toon("#16242F", 0.2), p.w / 2 + 0.5, p.h / 2, -2.9)); // dinding belakang
  for (let x = 2; x < p.w; x += 2.4) g.add(box(0.2, p.h, 0.3, toon("#0F1922"), x, p.h / 2, -2.7));
  // neon bunker: emissive + halo + bias lantai (tanpa PointLight)
  const neon = new THREE.MeshBasicMaterial({ color: C.fluorescent });
  for (const x of [3, 8, 13]) {
    g.add(box(1.6, 0.07, 0.2, neon, x, p.h - 0.08, -1.2));
    const h = halo(LC.bunkerNeon, 3.4, 1.6, 0.6);
    h.position.set(x, p.h - 0.6, -0.8);
    const w = floorWash(LC.bunkerNeon, 6, 3.4, 0.3);
    w.position.set(x, 0.03, -1.0);
    g.add(h, w);
  }
  const glow = halo(LC.bunkerNeon, 6, 3, 0.5);
  glow.position.set(4, p.h - 0.4, -0.5);
  g.add(glow);
  // gundukan tanah di atas terowongan
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon("#0B141C"));
  hill.scale.set(p.w * 0.7, 3.2, 4);
  hill.position.set(p.w / 2 + 1, p.h + 0.3, -4.5);
  g.add(hill);
  return g;
}

/** Tiang lampu alarm (untuk sorot tanpa menara). */
export function buildLampPole(pivotLocalX: number, pivotY: number): THREE.Object3D {
  const g = new THREE.Group();
  const steel = toon("#18232E", 0.4);
  g.add(cyl(0.1, pivotY, steel, pivotLocalX, pivotY / 2, -2.6, 8));
  g.add(box(0.5, 0.35, 0.5, steel, pivotLocalX, pivotY, -2.6));
  return g;
}
