// Pembuat mesh greybox+ untuk prop luar ruang Level 1 (hutan, pagar, parit, area truk).
// Semua koordinat lokal: origin = sudut kiri-bawah prop (prop.x, prop.y), z=0 bidang main.
import * as THREE from "three";
import type { LevelProp } from "./LevelSchema";
import { FENCE_PATROL_TUNE as FP, POSTER_TUNE as PT, PROP_COLORS as C } from "./levelConfig";
import { LIGHT_COLORS } from "./lightTune";
import type { TerrainSampler } from "./Terrain";
import { TERRAIN_TUNE } from "./terrainTune";
import { floorWash, halo } from "../scenes/GlowKit";
import { chainLinkTexture, posterTexture, radialTexture, toon, warningSignTexture } from "../scenes/ToonKit";

export type BuildCtx = { palette: { hazardAccentHex: string; rimLightBlueHex: string; playGroundHex: string } };

export const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};
export const cyl = (r: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  return m;
};

/** Kandang kawat: rangka + jeruji vertikal sebagai LineSegments (murah). */
export function wireCage(w: number, h: number, d: number, hex = "#6F8597"): THREE.LineSegments {
  const pts: number[] = [];
  const edge = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
  const e = edge.attributes.position.array as ArrayLike<number>;
  for (let i = 0; i < e.length; i++) pts.push(e[i]);
  const bars = Math.max(3, Math.round(w / 0.12));
  for (let i = 1; i < bars; i++) {
    const x = -w / 2 + (w * i) / bars;
    pts.push(x, -h / 2, d / 2, x, h / 2, d / 2, x, -h / 2, -d / 2, x, h / 2, -d / 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.8 }));
}

export function buildPosterPost(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const skirt = TERRAIN_TUNE.enabled ? TERRAIN_TUNE.propSkirtDepthM : 0;
  const totalH = p.h + skirt;
  const post = cyl(0.11, totalH, toon(C.wood, 0.4), 0.15, p.h - totalH / 2, -0.6, 7);
  post.rotation.z = 0.03;
  const posterHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture(PT.haloHex, "rgba(203,234,248,0)"),
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
  }));
  posterHalo.scale.set(PT.haloSize[0], PT.haloSize[1], 1);
  posterHalo.position.set(0.15, PT.posY, PT.posZ - 0.05);
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(PT.widthM, PT.heightM),
    new THREE.MeshToonMaterial({ map: posterTexture(), color: PT.tintHex, emissive: PT.emissiveHex, emissiveIntensity: 0.55, side: THREE.DoubleSide, fog: false }),
  );
  paper.position.set(0.15, PT.posY, PT.posZ);
  paper.rotation.z = -0.05;
  paper.renderOrder = 4;
  g.add(post, posterHalo, paper);
  return g;
}

export function buildFenceGap(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const clear = p.crawlUnderClearance ?? 0.62;
  const metal = toon("#3B4B59", 0.65, "#7FB4E0");
  const postDark = toon("#26333E", 0.55, "#7FB4E0");
  const tex = chainLinkTexture();
  const zFront = FP.frontSidePostZ;
  const zBack = FP.backFenceZ;

  // Jaring kawat tebal pada garis pagar utama (x = 0.15)
  const panel = (z0: number, z1: number, y0: number, ro: number) => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set((z1 - z0) / 0.22, (p.h - y0) / 0.22);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, p.h - y0), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.y = Math.PI / 2;
    m.position.set(0.15, y0 + (p.h - y0) / 2, (z0 + z1) / 2);
    m.renderOrder = ro;
    g.add(m);
  };
  panel(zBack, -0.7, 0, 3);
  panel(-0.7, 0.7, clear, 6); // celah galian di bawah pagar tetap terbuka penuh (0.62 m)
  panel(0.7, zFront, 0, 6);

  // Tiang vertikal tebal + topi tiang logam + palang atas & ambang + penyangga miring sisi depan
  for (const z of [zBack, -4.6, -2.5, -0.7, 0.7, zFront]) {
    const r = Math.abs(z) < 0.8 || z === zFront ? FP.postRadiusM : FP.postRadiusM * 0.82;
    g.add(cyl(r, p.h + 0.35, postDark, 0.15, (p.h + 0.35) / 2, z, 8), cyl(r * 1.25, 0.07, metal, 0.15, p.h + 0.37, z, 8));
  }
  g.add(box(0.11, 0.09, zFront - zBack, metal, 0.15, p.h - 0.03, (zFront + zBack) / 2), box(0.12, 0.07, 1.44, metal, 0.15, clear + 0.03, 0));
  for (const z of [-0.7, 0.7, zFront]) {
    const brace = cyl(FP.braceRadiusM, 1.65, postDark, -0.38, 0.68, z, 7);
    brace.rotation.z = -0.62;
    g.add(brace);
  }
  // Kawat berduri 3 lapis di puncak pagar
  const wire: number[] = [];
  for (let k = 0; k < 3; k++) wire.push(0.15 - k * 0.06, p.h + 0.08 + k * 0.13, zBack, 0.15 - k * 0.06, p.h + 0.08 + k * 0.13, zFront);
  const wg = new THREE.BufferGeometry();
  wg.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
  g.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: "#8FA8BC" })));

  // Papan simbol bahaya/karantina menghadap pemain (tanpa teks) di tiang depan & sebelah celah
  const signMat = new THREE.MeshBasicMaterial({ map: warningSignTexture(), side: THREE.DoubleSide });
  const signNear = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.4), signMat);
  signNear.rotation.y = -Math.PI / 2 + 0.25;
  signNear.position.set(0.06, 1.38, 0.72);
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.48), signMat);
  signFront.rotation.y = -Math.PI / 2 + 0.35;
  signFront.position.set(0.04, 1.55, zFront - 0.12);
  const shade = floorWash("#03070C", 1.5, zFront - zBack, 0.42);
  shade.position.set(0.15, 0.015, (zFront + zBack) / 2);
  g.add(signNear, signFront, shade);

  // Pagar kawat sejajar di belakang (z = -7) dengan tiang & kawat tebal memanjang ke area musuh
  const backLen = FP.backFenceLengthM;
  const back = tex.clone();
  back.needsUpdate = true;
  back.repeat.set(backLen / 0.24, p.h / 0.24);
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(backLen, p.h), new THREE.MeshBasicMaterial({ map: back, transparent: true, opacity: 0.78, depthWrite: false }));
  bm.position.set(0.15 + backLen / 2, p.h / 2, zBack);
  bm.renderOrder = 3;
  g.add(bm, box(backLen, 0.08, 0.09, postDark, 0.15 + backLen / 2, p.h, zBack));
  for (let bx = 3.5; bx <= backLen; bx += 3.5) g.add(cyl(FP.postRadiusM * 0.85, p.h + 0.3, postDark, 0.15 + bx, (p.h + 0.3) / 2, zBack, 7));

  // Sejumput bulu putih tersangkut di celah merangkak
  const fur = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), toon(C.dogWhite, 1.2, "#CBEAF8", "#3A4A55"));
  fur.scale.set(1.6, 0.6, 1);
  fur.position.set(0.25, clear - 0.02, 0.35);
  g.add(fur);
  return g;
}

/** Jejak tapak kaki anjing kecil di lumpur: kompas alami tanpa UI. */
export function buildFootprints(p: LevelProp, skip: [number, number][], terrain?: TerrainSampler): THREE.Object3D {
  const geo = new THREE.CircleGeometry(0.045, 6);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: "#05090D", transparent: true, opacity: 0.55, depthWrite: false });
  const count = Math.floor(p.w / 0.28);
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3(1, 1, 1.4);
  const baseGy = TERRAIN_TUNE.enabled && terrain ? terrain.groundY(p.x) : 0;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const gx = p.x + i * 0.28;
    if (skip.some(([a, b]) => gx > a && gx < b)) continue;
    const z = 0.35 + (i % 2 ? 0.07 : -0.07);
    const gy = TERRAIN_TUNE.enabled && terrain ? terrain.groundY(gx) - baseGy : 0;
    const slope = TERRAIN_TUNE.enabled && terrain ? Math.atan(terrain.slopeAt(gx)) : 0;
    e.set(0, 0, slope);
    m.compose(v.set(i * 0.28, gy + 0.012, z), q.setFromEuler(e), sc);
    inst.setMatrixAt(n++, m);
  }
  inst.count = n;
  return inst;
}

export function buildCages(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const spots = [[0.4, 0, 0.5, 0], [1.8, 0, -0.9, 0.3], [3.2, 0, 0.9, -0.2], [4.6, 0, -0.4, 1.57], [6.5, 0, 0.3, 0.6]];
  spots.forEach(([x, , z, rot], i) => {
    const s = 0.45 + (i % 3) * 0.12;
    const c = wireCage(s * 1.2, s, s * 0.9);
    c.position.set(x, s / 2, z);
    c.rotation.set(i === 3 ? 1.57 : 0, rot, 0);
    if (i === 3) c.position.y = (s * 0.9) / 2;
    g.add(c);
  });
  g.add(box(1.4, 0.06, 0.9, toon(C.metal), 2.6, 0.03, -0.2)); // pintu kandang copot
  return g;
}

export function buildBarrels(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const mat = toon("#26343F", 0.5);
  const n = Math.max(1, Math.round(p.w / 0.72));
  for (let i = 0; i < n; i++) {
    const b = cyl(0.33, p.h, mat, 0.36 + i * 0.7, p.h / 2, 0.75, 14);
    g.add(b, cyl(0.335, 0.05, toon("#3A4A57"), b.position.x, p.h * 0.3, 0.75, 14), cyl(0.335, 0.05, toon("#3A4A57"), b.position.x, p.h * 0.75, 0.75, 14));
  }
  g.add(cyl(0.33, p.h, mat, p.w * 0.5, 0.33, -0.4, 14).rotateZ(Math.PI / 2));
  return g;
}

export function buildSackPile(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const mat = toon("#2C3743", 0.4);
  const geo = new THREE.SphereGeometry(0.42, 10, 7);
  const spots = [[0.35, 0.22], [0.95, 0.22], [p.w - 0.3, 0.22], [0.65, 0.58], [1.15, 0.6]];
  for (const [x, y] of spots) {
    const s = new THREE.Mesh(geo, mat);
    s.scale.set(0.95, 0.55, 0.8);
    s.position.set(Math.min(x, p.w - 0.2), y, 0.75);
    g.add(s);
  }
  return g;
}

export function buildCrateStack(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const wood = toon("#2E2B25", 0.45);
  const trim = toon("#1C1A16");
  const add = (w: number, h: number, x: number, y: number, z: number, r = 0) => {
    const c = box(w, h, w * 0.9, wood, x, y, z);
    c.rotation.y = r;
    c.add(box(w * 1.01, 0.06, w * 0.91, trim, 0, h / 2 - 0.05, 0), box(w * 1.01, 0.06, w * 0.91, trim, 0, -h / 2 + 0.05, 0));
    g.add(c);
  };
  add(p.w * 0.6, p.h * 0.62, p.w * 0.32, p.h * 0.31, 0.8);
  add(p.w * 0.5, p.h * 0.5, p.w * 0.78, p.h * 0.25, 0.6, 0.2);
  add(p.w * 0.45, p.h * 0.38, p.w * 0.4, p.h * 0.62 + p.h * 0.19, 0.75, -0.15);
  return g;
}

/** Peti kayu yang bisa didorong (posisi diperbarui tiap frame oleh scene). */
export function buildPushCrate(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const c = box(p.w, p.h, 1.1, toon("#3A3328", 0.8), p.w / 2, p.h / 2, 0);
  g.add(c);
  const trim = toon("#211D17");
  c.add(box(p.w + 0.02, 0.08, 1.12, trim, 0, p.h / 2 - 0.06, 0), box(p.w + 0.02, 0.08, 1.12, trim, 0, -p.h / 2 + 0.06, 0));
  const diag = box(Math.hypot(p.w, p.h) * 0.9, 0.08, 0.02, trim, 0, 0, 0.56);
  diag.rotation.z = Math.atan2(p.h, p.w);
  c.add(diag);
  return g;
}

export function buildTruck(p: LevelProp, ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const clear = p.crawlUnderClearance ?? 0.75;
  const body = toon("#1B2733", 0.6);
  const cargoW = p.w - 1.9;
  g.add(box(cargoW, p.h - clear - 0.2, 2.4, body, cargoW / 2, clear + 0.2 + (p.h - clear - 0.2) / 2, -0.25));
  for (let i = 1; i < 8; i++) g.add(box(0.04, p.h - clear - 0.4, 0.02, toon("#141E28"), (cargoW * i) / 8, (p.h + clear) / 2 + 0.1, 0.96));
  g.add(box(1.2, 0.08, 0.02, toon("#0A1016"), cargoW * 0.62, p.h - 0.55, 0.97)); // celah ventilasi
  g.add(box(p.w - 0.2, 0.18, 1.6, toon("#0E151C"), p.w / 2, clear + 0.1, -0.25)); // sasis
  const cab = box(1.8, 2.3, 2.3, body, p.w - 0.9, clear + 1.15, -0.25);
  cab.add(box(0.05, 0.7, 1.9, new THREE.MeshBasicMaterial({ color: "#2A4055" }), 0.88, 0.45, 0));
  g.add(cab);
  const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 14).rotateX(Math.PI / 2);
  const wm = toon("#07090C");
  for (const x of [0.9, 2.0, cargoW - 0.6, p.w - 0.9]) for (const z of [-1.35, 0.85]) {
    const w = new THREE.Mesh(wheel, wm);
    w.position.set(x, 0.42, z);
    g.add(w);
  }
  // lampu belakang merah + halo di kabut + bias merah di tanah (tanpa PointLight)
  const red = new THREE.MeshBasicMaterial({ color: ctx.palette.hazardAccentHex });
  for (const z of [-1.2, 0.7]) {
    g.add(box(0.05, 0.18, 0.28, red, -0.02, clear + 0.45, z));
    const h = halo(LIGHT_COLORS.tailRed, 1.1, 1.1, 0.95);
    h.position.set(-0.12, clear + 0.45, z);
    g.add(h);
  }
  const fogHalo = halo(LIGHT_COLORS.tailRed, 5.2, 3.2, 0.38);
  fogHalo.position.set(-0.7, clear + 0.55, -0.25);
  g.add(fogHalo);
  const wash = floorWash(LIGHT_COLORS.tailRed, 3.4, 3.6, 0.4);
  wash.position.set(-1.7, 0.03, -0.25);
  g.add(wash);
  return g;
}

export function buildTower(p: LevelProp): THREE.Object3D {
  const g = new THREE.Group();
  const steel = toon("#18232E", 0.35);
  const z0 = -2.2, z1 = -3.6;
  for (const x of [0.1, p.w - 0.1]) for (const z of [z0, z1]) g.add(cyl(0.07, p.h, steel, x, p.h / 2, z, 6));
  for (let y = 1; y < p.h - 0.5; y += 1.6) {
    for (const z of [z0, z1]) {
      const br = box(Math.hypot(p.w, 1.6), 0.06, 0.06, steel, p.w / 2, y + 0.8, z);
      br.rotation.z = (y / 1.6) % 2 < 1 ? 0.67 : -0.67;
      g.add(br, box(p.w, 0.06, 0.06, steel, p.w / 2, y, z));
    }
  }
  g.add(box(p.w + 0.6, 1.2, 1.9, toon("#1F2C38", 0.4), p.w / 2, p.h + 0.5, (z0 + z1) / 2));
  g.add(box(p.w + 1.0, 0.12, 2.3, steel, p.w / 2, p.h + 1.15, (z0 + z1) / 2));
  return g;
}
