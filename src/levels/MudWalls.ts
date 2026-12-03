// Dinding lumpur berstrata untuk sisi parit dan tebing: lapisan bertonjolan halus dengan tepi memudar (feather alpha).
import * as THREE from "three";
import { seeded } from "../scenes/FxKit";
import { setShadows } from "../scenes/ShadowKit";
import { toon } from "../scenes/ToonKit";
import { MUD_TUNE as T } from "./fxTune";
import type { LevelData } from "./LevelSchema";

type Buf = { pos: number[]; nor: number[]; alpha: number[]; idx: number[] };
type Edge = { x: number; dir: 1 | -1; yBot: number; yTop: number };
const newBuf = (): Buf => ({ pos: [], nor: [], alpha: [], idx: [] });

function vertAlpha(y: number, z: number, yBot: number, yTop: number): number {
  const fz = THREE.MathUtils.smoothstep(T.zFront - z, 0, T.zFeatherM);
  const fyBot = THREE.MathUtils.smoothstep(y - yBot, 0, T.yFeatherM);
  const fyTop = THREE.MathUtils.smoothstep(yTop - y, 0, 0.06);
  return fz * fyBot * fyTop;
}

/** Empat titik dengan alpha per-vertex, urutan putaran disesuaikan otomatis agar normal menghadap n. */
function quad(b: Buf, p: number[][], n: [number, number, number], yBot: number, yTop: number): void {
  const a = p[0]!, c = p[1]!, d = p[2]!;
  const ux = c[0]! - a[0]!, uy = c[1]! - a[1]!, uz = c[2]! - a[2]!;
  const vx = d[0]! - a[0]!, vy = d[1]! - a[1]!, vz = d[2]! - a[2]!;
  const dot = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
  const i = b.pos.length / 3;
  for (const v of p) {
    b.pos.push(v[0]!, v[1]!, v[2]!);
    b.nor.push(n[0], n[1], n[2]);
    b.alpha.push(vertAlpha(v[1]!, v[2]!, yBot, yTop));
  }
  if (dot >= 0) b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  else b.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
}

function addWall(body: Buf[], lip: Buf, e: Edge, rnd: () => number): void {
  const { x, dir: s, yBot, yTop } = e;
  const nz = Math.max(2, Math.round((T.zFront - T.zBack) / T.segM));
  const dz = (T.zFront - T.zBack) / nz;
  const top = yTop - 0.03;
  const ys: number[] = [yBot];
  while (ys[ys.length - 1]! < top) {
    const h = T.layerH[0] + rnd() * (T.layerH[1] - T.layerH[0]);
    let y = Math.min(top, ys[ys.length - 1]! + h);
    if (top - y < 0.12) y = top;
    ys.push(y);
  }
  const L = ys.length - 1;
  const P: number[][] = [];
  for (let l = 0; l < L; l++) {
    const hard = rnd() < 0.4;
    const base = l === L - 1 ? 0.06 : hard ? T.protrude[1] * (0.65 + 0.35 * rnd()) : T.protrude[0] + rnd() * 0.04;
    const row: number[] = [];
    for (let k = 0; k < nz; k++) row.push(Math.max(0, base + (rnd() - 0.5) * 2 * T.jitter));
    P.push(row);
  }
  for (let l = 0; l < L; l++) {
    const y0 = ys[l]!, y1 = ys[l + 1]!;
    for (let k = 0; k < nz; k++) {
      const z0 = T.zBack + k * dz, z1 = z0 + dz;
      const p = P[l]![k]!, xf = x + s * p;
      const tb = body[(l * 5 + (k % 5 === 0 ? 1 : 0)) % body.length]!;
      quad(tb, [[xf, y0, z0], [xf, y0, z1], [xf, y1, z1], [xf, y1, z0]], [s, 0, 0], yBot, yTop);
      const pn = l + 1 < L ? P[l + 1]![k]! : 0;
      if (p > pn + 0.02) {
        const xn = x + s * pn;
        quad(tb, [[xn, y1, z0], [xf, y1, z0], [xf, y1, z1], [xn, y1, z1]], [0, 1, 0], yBot, yTop);
        const xi = x + s * (p - Math.min(T.lipW, p - pn));
        quad(lip, [[xi, y1 + 0.004, z0], [xf, y1 + 0.004, z0], [xf, y1 + 0.004, z1], [xi, y1 + 0.004, z1]], [0, 1, 0], yBot, yTop);
      }
      if (k + 1 < nz) {
        const pnx = P[l]![k + 1]!;
        if (Math.abs(p - pnx) > 0.02) {
          const xa = x + s * p, xb = x + s * pnx;
          quad(tb, [[xa, y0, z1], [xb, y0, z1], [xb, y1, z1], [xa, y1, z1]], [0, 0, p > pnx ? 1 : -1], yBot, yTop);
        }
      }
    }
  }
}

function findEdges(d: LevelData): Edge[] {
  const out: Edge[] = [];
  for (const pl of d.platforms) {
    if (pl.kind !== "ground") continue;
    const top = pl.y + pl.h;
    for (const dir of [-1, 1] as const) {
      const ex = dir < 0 ? pl.x : pl.x + pl.w;
      if (ex <= d.bounds.minX + 1.0 || ex >= d.bounds.maxX - 1.0) continue;
      const touching = d.platforms.some(
        (o) => o !== pl && o.kind !== "catwalk" && o.x <= ex + 0.05 && o.x + o.w >= ex - 0.05 && o.y < top && o.y + o.h > pl.y,
      );
      if (touching) continue;
      const hz = d.hazards.find((h) => ex >= h.x - 0.3 && ex <= h.x + h.w + 0.3);
      if (!hz) continue; // hanya bangun dinding lumpur pada tepi parit/hazard aktual
      const yBot = -hz.depth - 0.3;
      if (top - yBot > 0.3) out.push({ x: ex, dir, yBot, yTop: top });
    }
  }
  return out;
}

function toGeo(b: Buf): THREE.BufferGeometry | null {
  if (!b.idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute("aAlpha", new THREE.Float32BufferAttribute(b.alpha, 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.idx), 1));
  return g;
}

function featherToon(hex: string, rim: number): THREE.MeshToonMaterial {
  const base = toon(hex, rim);
  const m = base.clone();
  m.transparent = true;
  m.depthWrite = false;
  const prevCompile = base.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    prevCompile?.call(m, sh, renderer);
    sh.vertexShader = "attribute float aAlpha;\nvarying float vMudAlpha;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vMudAlpha = aAlpha;");
    sh.fragmentShader = "varying float vMudAlpha;\n" +
      sh.fragmentShader.replace("gl_FragColor = vec4( outgoingLight, diffuseColor.a );", "gl_FragColor = vec4( outgoingLight, diffuseColor.a * vMudAlpha );");
  };
  m.customProgramCacheKey = () => `mudFeather|${hex}|${rim}`;
  return m;
}

export function buildMudWalls(data: LevelData): THREE.Group {
  const g = new THREE.Group();
  g.name = "mudWalls";
  const body = T.tones.map(newBuf);
  const lip = newBuf();
  const rnd = seeded(T.seed);
  for (const e of findEdges(data)) addWall(body, lip, e, rnd);
  body.forEach((b, i) => {
    const geo = toGeo(b);
    if (geo) {
      const m = new THREE.Mesh(geo, featherToon(T.tones[i]!, T.rim));
      m.renderOrder = 1;
      g.add(m);
    }
  });
  const lg = toGeo(lip);
  if (lg) {
    const lm = new THREE.Mesh(
      lg,
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(T.lipColor) }, uOpacity: { value: T.lipOpacity } },
        vertexShader: "attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor, uOpacity * vA); #include <tonemapping_fragment> #include <colorspace_fragment> }",
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    lm.renderOrder = 2;
    g.add(lm);
  }
  setShadows(g, false, true);
  return g;
}
