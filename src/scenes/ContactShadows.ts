// Contact shadow: blob gelap radial di bawah aktor dan prop (satu helper bersama, material dipakai ulang).
// Dengan ?shadow=off semua blob disembunyikan.
import * as THREE from "three";
import { LIGHT_TUNE as T } from "../levels/lightTune";
import type { TerrainSampler } from "../levels/Terrain";
import { TERRAIN_TUNE } from "../levels/terrainTune";
import { shadowTier } from "./ShadowKit";
import { radialTexture } from "./ToonKit";

const GY = 0.02;
let geo: THREE.BufferGeometry | null = null;
let tex: THREE.CanvasTexture | null = null;
const mats = new Map<string, THREE.MeshBasicMaterial>();

const texture = () => (tex ??= radialTexture("rgba(0,0,0,0.9)", "rgba(0,0,0,0)"));
const geometry = () => (geo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

function makeMat(opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: texture(), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/** Lepas cache bersama (geometry, texture, material blob). Panggil SETELAH scene dilepas; cache dibuat ulang saat dipakai lagi. */
export function resetContactShadows(): void {
  geo?.dispose();
  tex?.dispose();
  for (const m of mats.values()) m.dispose();
  geo = null;
  tex = null;
  mats.clear();
}

/** Opasitas dasar: lebih tipis di HIGH karena bayangan nyata sudah ada; 0 bila ?shadow=off. */
export const blobBase = (): number => {
  const t = shadowTier();
  return t === "off" ? 0 : t === "high" ? T.blobOpacityHigh : T.blobOpacity;
};

/** Blob datar di bidang XZ (w = lebar x, d = kedalaman z). Posisikan oleh pemanggil. */
export function blob(w: number, d: number, opacity = blobBase()): THREE.Mesh {
  const key = opacity.toFixed(2);
  let mat = mats.get(key);
  if (!mat) mats.set(key, (mat = makeMat(opacity)));
  const m = new THREE.Mesh(geometry(), mat);
  m.scale.set(w, 1, d);
  m.visible = shadowTier() !== "off" && opacity > 0;
  m.userData.blob = true;
  return m;
}

/** Blob aktor. Anya: mengecil dan memudar mengikuti tinggi lompat (tinggi relatif ke permukaan terakhir yang dipijak). */
export class ActorBlobs {
  private anyaMesh: THREE.Mesh;
  private anyaMat: THREE.MeshBasicMaterial;
  private dogMesh: THREE.Mesh;
  private sentries: THREE.Mesh[] = [];
  private surfaceY = 0;
  private disposed = false;

  constructor(private scene: THREE.Scene, nSentries: number, private terrain?: TerrainSampler) {
    this.anyaMat = makeMat(blobBase());
    this.anyaMesh = new THREE.Mesh(geometry(), this.anyaMat);
    this.anyaMesh.visible = shadowTier() !== "off";
    this.dogMesh = blob(T.dogBlob[0], T.dogBlob[1]);
    scene.add(this.anyaMesh, this.dogMesh);
    for (let i = 0; i < nSentries; i++) {
      const b = blob(T.sentryBlob[0], T.sentryBlob[1]);
      this.sentries.push(b);
      scene.add(b);
    }
  }

  anya(x: number, y: number, grounded: boolean, climbing: boolean, crawl: boolean): void {
    const useT = TERRAIN_TUNE.enabled && !!this.terrain;
    const tY = useT ? this.terrain!.groundY(x) : 0;
    if ((grounded && !climbing) || y < this.surfaceY) this.surfaceY = y;
    const refY = useT && !climbing && y <= Math.max(this.surfaceY, tY) + 1.5 ? Math.max(this.surfaceY, tY) : this.surfaceY;
    const h = Math.max(0, y - refY);
    const k = Math.min(1, h / T.jumpFadeM);
    const w = T.anyaBlob[0] * (crawl ? 1.6 : 1) * (1 - k * T.jumpShrink);
    this.anyaMesh.scale.set(w, 1, T.anyaBlob[1] * (1 - k * T.jumpShrink));
    this.anyaMesh.position.set(x, refY + GY, 0.05);
    this.anyaMesh.rotation.z = useT ? Math.atan(this.terrain!.slopeAt(x)) * TERRAIN_TUNE.blobTiltK : 0;
    this.anyaMat.opacity = blobBase() * (1 - k);
  }

  dog(x: number, y: number): void {
    this.dogMesh.position.set(x, y + GY, 0.3);
  }

  sentry(i: number, x: number, y: number): void {
    this.sentries[i]?.position.set(x, y + GY, -0.35);
  }

  /** Lepas blob dari scene dan material milik Anya. Geometry dan texture bersama dilepas oleh resetContactShadows(). Idempoten. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.anyaMesh, this.dogMesh, ...this.sentries);
    this.anyaMat.dispose();
  }
}
