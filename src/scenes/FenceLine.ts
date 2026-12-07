// Pagar perimeter luar dekoratif (x 20–78, z = -3): tiang berpenampang menghadap pemain + kawat 2.5x lebih tebal.
import * as THREE from "three";
import { GUARD_TUNE } from "../levels/guardTune";
import { FENCE_PATROL_TUNE as FP } from "../levels/levelConfig";
import { toon } from "./ToonKit";

function thickWireTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  const lw = FP.wireThicknessPx * GUARD_TUNE.fence.wireThickMult;
  g.lineCap = "round";
  g.strokeStyle = "rgba(6,12,18,0.92)";
  g.lineWidth = lw + 2.4;
  g.beginPath();
  g.moveTo(0, 64); g.lineTo(64, 0); g.lineTo(128, 64); g.lineTo(64, 128); g.closePath();
  g.moveTo(0, 0); g.lineTo(128, 128); g.moveTo(128, 0); g.lineTo(0, 128);
  g.stroke();
  g.strokeStyle = "rgba(182,208,228,0.96)";
  g.lineWidth = lw;
  g.beginPath();
  g.moveTo(0, 64); g.lineTo(64, 0); g.lineTo(128, 64); g.lineTo(64, 128); g.closePath();
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class FenceLine {
  readonly group = new THREE.Group();
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];

  constructor(scene: THREE.Scene) {
    const f = GUARD_TUNE.fence;
    const len = f.x1 - f.x0;
    const cx = (f.x0 + f.x1) * 0.5;
    this.group.name = "ambientFenceLine";

    const postMat = toon("#26333E", 0.55, "#7FB4E0");
    const capMat = toon("#3B4B59", 0.65, "#7FB4E0");
    const wireTex = thickWireTexture();
    wireTex.repeat.set(len / 0.28, f.heightM / 0.28);
    this.texs.push(wireTex);

    const wireMat = new THREE.MeshBasicMaterial({
      map: wireTex, transparent: true, alphaTest: 0.22, depthWrite: false, side: THREE.DoubleSide,
    });
    const meshGeo = new THREE.PlaneGeometry(len, f.heightM);
    const topRailGeo = new THREE.BoxGeometry(len, 0.09, 0.12);
    const midRailGeo = new THREE.BoxGeometry(len, 0.06, 0.08);
    const postGeo = new THREE.BoxGeometry(f.postW, f.heightM + 0.35, f.postD);
    const capGeo = new THREE.BoxGeometry(f.postW + 0.04, 0.07, f.postD + 0.04);
    const braceGeo = new THREE.BoxGeometry(0.08, 1.55, 0.09);
    this.geos.push(meshGeo, topRailGeo, midRailGeo, postGeo, capGeo, braceGeo);
    this.mats.push(wireMat, postMat, capMat);

    const mesh = new THREE.Mesh(meshGeo, wireMat);
    mesh.position.set(cx, f.heightM * 0.5, f.z);
    mesh.renderOrder = 4;

    const topRail = new THREE.Mesh(topRailGeo, capMat);
    topRail.position.set(cx, f.heightM - 0.02, f.z);
    const botRail = new THREE.Mesh(midRailGeo, postMat);
    botRail.position.set(cx, 0.14, f.z);
    this.group.add(mesh, topRail, botRail);

    for (let x = f.x0; x <= f.x1 + 0.01; x += f.postSpacingM) {
      const px = Math.min(f.x1, x);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, (f.heightM + 0.35) * 0.5, f.z);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(px, f.heightM + 0.36, f.z);
      const brace = new THREE.Mesh(braceGeo, postMat);
      brace.position.set(px, 0.62, f.z - 0.52);
      brace.rotation.x = 0.62;
      this.group.add(post, cap, brace);
    }

    const barbPts: number[] = [];
    for (let k = 0; k < 3; k++) {
      const y = f.heightM + 0.1 + k * 0.12;
      const z = f.z - k * 0.04;
      barbPts.push(f.x0, y, z, f.x1, y, z);
    }
    const barbGeo = new THREE.BufferGeometry();
    barbGeo.setAttribute("position", new THREE.Float32BufferAttribute(barbPts, 3));
    const barbMat = new THREE.LineBasicMaterial({ color: "#8FA8BC" });
    this.geos.push(barbGeo);
    this.mats.push(barbMat);
    this.group.add(new THREE.LineSegments(barbGeo, barbMat));
    scene.add(this.group);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.texs.forEach((t) => t.dispose());
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.length = 0;
    this.geos.length = 0;
    this.mats.length = 0;
  }
}
