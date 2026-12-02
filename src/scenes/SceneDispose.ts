// Pelepasan sumber daya GPU seluruh scene. Aman dipanggil dua kali (dispose three.js idempoten).
import * as THREE from "three";

const killTexture = (v: unknown): void => {
  const t = v as THREE.Texture | null | undefined;
  if (t && t.isTexture) t.dispose();
};

function killMaterial(m: THREE.Material): void {
  const rec = m as unknown as Record<string, unknown>;
  for (const k of Object.keys(rec)) killTexture(rec[k]); // map, alphaMap, gradientMap, dst.
  const u = (m as THREE.ShaderMaterial).uniforms as Record<string, { value: unknown }> | undefined;
  if (u) for (const k of Object.keys(u)) killTexture(u[k]?.value); // tekstur di uniform shader
  m.dispose();
}

type LightLike = { isLight?: boolean; shadow?: THREE.LightShadow; dispose?: () => void };

export function disposeScene(scene: THREE.Scene): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if (mesh.geometry && !geos.has(mesh.geometry)) {
      geos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) {
      if (!mats.has(x)) {
        mats.add(x);
        killMaterial(x);
      }
    }
    const light = o as unknown as LightLike;
    if (light.isLight) {
      const sh = light.shadow;
      if (sh) {
        sh.map?.dispose();
        sh.map = null;
        sh.dispose();
      }
      light.dispose?.();
    }
  });
  killTexture(scene.background);
  scene.background = null;
  scene.clear(); // lepas semua anak: bulan, SpotLight, blob, AO, halo, hujan, pantulan
}
