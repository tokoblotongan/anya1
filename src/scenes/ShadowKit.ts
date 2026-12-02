// Tingkat kualitas bayangan, rig "bulan" (kamera bayangan mengikuti pemain), dan penanda pelempar/penerima.
import * as THREE from "three";
import { LIGHT_TUNE as T } from "../levels/lightTune";
import { urlParam } from "./UrlFlags";

export type ShadowTier = "off" | "high" | "low";
let tier: ShadowTier | null = null;

/**
 * high bila pointer: fine (PC), low untuk layar sentuh. Dihitung sekali.
 * Query URL ?shadow=off|low|high menimpa semuanya. off = tanpa peta bayangan dan tanpa blob.
 */
export function shadowTier(): ShadowTier {
  if (tier) return tier;
  const q = urlParam("shadow");
  if (q === "off" || q === "low" || q === "high") tier = q;
  else if (T.shadowTier !== "auto") tier = T.shadowTier;
  else tier = typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches ? "high" : "low";
  return tier;
}

/** Panggil SEBELUM material pertama dikompilasi. */
export function applyRendererShadows(r: THREE.WebGLRenderer): void {
  r.shadowMap.enabled = shadowTier() === "high";
  r.shadowMap.type = THREE.PCFSoftShadowMap;
}

const Y = new THREE.Vector3(0, 1, 0);

/** DirectionalLight bulan. Di HIGH kamera bayangan ortografik mengikuti pemain, dikunci ke piksel peta agar tak berkedip. */
export class MoonRig {
  readonly light: THREE.DirectionalLight;
  private off = new THREE.Vector3(...T.moonOffset);
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private p = new THREE.Vector3();
  private tu = (2 * T.shadowHalfW) / T.shadowMapSize;
  private tv = (2 * T.shadowHalfH) / T.shadowMapSize;
  private disposed = false;

  constructor(private scene: THREE.Scene, hex: string) {
    const l = new THREE.DirectionalLight(hex, T.moonIntensity);
    l.name = "moon";
    const dir = this.off.clone().negate().normalize();
    this.right.crossVectors(dir, Y).normalize();
    this.up.crossVectors(this.right, dir).normalize();
    if (shadowTier() === "high") {
      l.castShadow = true;
      const s = l.shadow;
      s.mapSize.set(T.shadowMapSize, T.shadowMapSize);
      const c = s.camera;
      c.left = -T.shadowHalfW; c.right = T.shadowHalfW;
      c.top = T.shadowHalfH; c.bottom = -T.shadowHalfH;
      c.near = T.shadowNear; c.far = T.shadowFar;
      c.updateProjectionMatrix();
      s.bias = T.shadowBias;
      s.normalBias = T.shadowNormalBias;
    }
    this.light = l;
    scene.add(l, l.target);
    this.follow(0, 0);
  }

  follow(x: number, y: number): void {
    this.p.set(x, y + 0.6, 0);
    const u = this.p.dot(this.right), v = this.p.dot(this.up);
    this.p.addScaledVector(this.right, Math.round(u / this.tu) * this.tu - u);
    this.p.addScaledVector(this.up, Math.round(v / this.tv) * this.tv - v);
    this.light.target.position.copy(this.p);
    this.light.position.copy(this.p).add(this.off);
  }

  /** Lepas shadow map dan lampu dari scene. Idempoten. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.light.shadow.map?.dispose();
    this.light.shadow.map = null;
    this.light.shadow.dispose();
    this.scene.remove(this.light, this.light.target);
    this.light.dispose();
  }
}

/**
 * Set pelempar/penerima pada semua mesh toon buram di bawah root. InstancedMesh ikut (gundukan dan batu tanah);
 * material transparan dan basic (emissive, halo, blob, AO, jejak kaki) dilewati.
 */
export function setShadows(root: THREE.Object3D, cast: boolean, receive: boolean): void {
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    if (!(mat as THREE.MeshToonMaterial).isMeshToonMaterial || mat.transparent) return;
    m.castShadow = cast;
    m.receiveShadow = receive;
  });
}

const CAST = new Set(["truck", "tower", "barrel", "crate", "poster_post", "fence_gap", "sack_pile", "gate", "warehouse", "bunker", "quarantine_cage"]);
const RECV = new Set(["warehouse", "bunker", "gate", "drain", "truck"]);

export const tagProp = (o: THREE.Object3D, kind: string): void => setShadows(o, CAST.has(kind), RECV.has(kind));
/** Tanah hanya menerima; atap dan catwalk melempar dan menerima. */
export const tagPlatform = (o: THREE.Object3D, kind: string): void => setShadows(o, kind !== "ground", true);
