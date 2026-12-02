// Kolam InstancedMesh: satu draw call per bentuk, dengan alpha per-instance untuk memudarkan siluet.
import * as THREE from "three";

const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
const E = new THREE.Euler(), M = new THREE.Matrix4();

/** Matriks sementara (dipakai ulang; InstPool.add menyalinnya). Rotasi dalam radian. */
export function xf(
  px: number, py: number, pz: number, rz = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0,
): THREE.Matrix4 {
  E.set(rx, ry, rz);
  return M.compose(P.set(px, py, pz), Q.setFromEuler(E), S.set(sx, sy, sz));
}

/** Material siluet polos dengan alpha per-instance (atribut aAlpha). */
export function fadeMaterial(hex: string, fog = false): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: hex, fog, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.userData.hasAlpha = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = "attribute float aAlpha;\nvarying float vAlpha;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlpha = aAlpha;");
    sh.fragmentShader = "varying float vAlpha;\n" +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vAlpha;");
  };
  m.customProgramCacheKey = () => "anyaFade";
  return m;
}

export class InstPool {
  readonly mesh: THREE.InstancedMesh;
  count = 0;
  private alphas?: Float32Array;
  private alphaAttr?: THREE.InstancedBufferAttribute;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly capacity: number, withAlpha = Boolean(mat.userData.hasAlpha)) {
    const g = withAlpha ? geo.clone() : geo;
    if (withAlpha) {
      this.alphas = new Float32Array(capacity).fill(1);
      this.alphaAttr = new THREE.InstancedBufferAttribute(this.alphas, 1);
      this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("aAlpha", this.alphaAttr);
    }
    this.mesh = new THREE.InstancedMesh(g, mat, capacity);
    this.mesh.count = 0;
  }

  add(matrix: THREE.Matrix4, color?: THREE.Color, alpha = 1): number {
    if (this.count >= this.capacity) return -1;
    const i = this.count++;
    this.mesh.setMatrixAt(i, matrix);
    if (color) this.mesh.setColorAt(i, color);
    if (this.alphas) this.alphas[i] = alpha;
    return i;
  }

  setAlpha(index: number, alpha: number): void {
    if (this.alphas && index >= 0 && index < this.count) this.alphas[index] = alpha;
  }

  uploadAlpha(): void {
    if (this.alphaAttr) this.alphaAttr.needsUpdate = true;
  }

  finish(): void {
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.alphaAttr) this.alphaAttr.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.mesh.frustumCulled = false;
  }
}
