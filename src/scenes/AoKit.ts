// Oklusi ambien palsu: bidang gradien gelap di pangkal dinding, tiang, kolong truk, dan pintu.
import * as THREE from "three";
import { LIGHT_TUNE as T } from "../levels/lightTune";

/** Sisi tergelap bidang: base = bawah, top = atas, left = kiri, right = kanan. */
export type AoKind = "base" | "top" | "left" | "right";

const DIRS: Record<AoKind, [number, number, number, number]> = {
  base: [0, 64, 0, 0],
  top: [0, 0, 0, 64],
  left: [0, 0, 64, 0],
  right: [64, 0, 0, 0],
};
const texCache = new Map<AoKind, THREE.CanvasTexture>();
const matCache = new Map<string, THREE.MeshBasicMaterial>();

function texture(kind: AoKind): THREE.CanvasTexture {
  const hit = texCache.get(kind);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const [x0, y0, x1, y1] = DIRS[kind];
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, "rgba(0,0,0,1)");
  gr.addColorStop(0.3, "rgba(0,0,0,0.5)");
  gr.addColorStop(0.65, "rgba(0,0,0,0.12)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(kind, t);
  return t;
}

/** Bidang tegak menghadap +z (default). Letakkan sedikit di depan permukaan yang digelapkan. */
export function aoPlane(kind: AoKind, w: number, h: number, opacity = T.aoOpacity): THREE.Mesh {
  const key = `${kind}|${opacity.toFixed(2)}`;
  let mat = matCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: texture(kind), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    matCache.set(key, mat);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.userData.ao = true;
  return m;
}
