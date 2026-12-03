// Kabut rendah bertepi lembut di pertemuan kabut terang dan tanah + tepi belakang tanah (horison).
import * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { RENDER_TUNE } from "../levels/levelConfig";
import { POLISH_TUNE } from "../levels/polishTune";
import { createTerrainSampler, type TerrainSampler } from "../levels/Terrain";
import { TERRAIN_TUNE } from "../levels/terrainTune";
import { lowTier } from "./FxKit";

const T = POLISH_TUNE.mist;
const TP = POLISH_TUNE.parit;
const TAU = Math.PI * 2;
const sm = THREE.MathUtils.smoothstep;

type Layer = { mesh: THREE.Mesh; tex: THREE.Texture; mat: THREE.MeshBasicMaterial; base: number; drift: number };

function mistTexture(): THREE.CanvasTexture {
  const w = T.texW, h = T.texH;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1);
    const prof = sm(v, 0, 0.16) * (1 - sm(v, 0.3, 1));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = 0.5
        + 0.26 * Math.sin(TAU * (u * 3 + v * 0.7))
        + 0.16 * Math.sin(TAU * (u * 7 + 0.31 + v * 1.9))
        + 0.1 * Math.sin(TAU * (u * 13 + 0.77 - v * 2.3));
      const a = Math.max(0, Math.min(1, prof * (0.5 + 0.5 * n)));
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function horizonGradTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.45, "rgba(255,255,255,0.65)");
  g.addColorStop(1, "rgba(255,255,255,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class GroundMist {
  private layers: Layer[] = [];
  private geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  private group = new THREE.Group();
  private horizonMesh: THREE.Mesh;
  private horizonTex: THREE.CanvasTexture;
  private horizonMat: THREE.MeshBasicMaterial;
  private endX: number;
  private disposed = false;
  private terrain: TerrainSampler;
  private baseY = 0;

  constructor(private scene: THREE.Scene, data: LevelData) {
    this.terrain = createTerrainSampler(data);
    this.endX = data.segments[data.segments.length - 1]?.x0 ?? data.bounds.maxX;
    const low = lowTier();
    const specs = low ? T.layers.slice(0, T.lowLayers) : T.layers;
    const k = low ? T.lowOpacityK : 1;
    const base = mistTexture();
    specs.forEach((s, i) => {
      const tex = i === 0 ? base : base.clone();
      tex.needsUpdate = true;
      tex.repeat.set(T.widthM / T.tileM, 1);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, color: T.color, transparent: true, opacity: s.op * k, depthWrite: false, fog: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.scale.set(T.widthM, s.h, 1);
      mesh.position.set(data.spawn.x, 0, s.z);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.layers.push({ mesh, tex, mat, base: s.op * k, drift: s.drift });
    });

    this.horizonTex = horizonGradTexture();
    this.horizonMat = new THREE.MeshBasicMaterial({
      map: this.horizonTex, color: T.horizonColor, transparent: true, opacity: T.horizonOpacity, depthWrite: false, fog: false,
    });
    this.horizonMesh = new THREE.Mesh(this.geo, this.horizonMat);
    this.horizonMesh.scale.set(T.widthM, T.horizonHeightM, 1);
    this.horizonMesh.position.set(data.spawn.x, -0.05, 5 - RENDER_TUNE.groundDepthM);
    this.horizonMesh.frustumCulled = false;
    this.group.add(this.horizonMesh);

    this.group.name = "groundMist";
    scene.add(this.group);
  }

  update(dt: number, time: number, camX: number, depthOffset = 0): void {
    const fade = 1 - sm(camX, this.endX - T.fadeM * 2, this.endX);
    const opK = 1 + (TP.mistOpacityK - 1) * Math.min(1, depthOffset / Math.max(0.01, TP.mistDepthM));
    if (TERRAIN_TUNE.enabled) {
      const targetY = (this.terrain.groundY(camX - 3) + this.terrain.groundY(camX) + this.terrain.groundY(camX + 3)) / 3;
      const k = dt >= 1 ? 1 : 1 - Math.exp(-dt / Math.max(0.05, TERRAIN_TUNE.mistFollowSmoothSec));
      this.baseY += (targetY - this.baseY) * k;
    } else {
      this.baseY = 0;
    }
    for (const l of this.layers) {
      l.mesh.position.x = camX;
      l.mesh.position.y = this.baseY - depthOffset;
      l.tex.offset.x = (camX + time * l.drift) / T.tileM;
      l.mat.opacity = l.base * fade * opK;
      l.mesh.visible = fade > 0.01;
    }
    this.horizonMesh.position.x = camX;
    this.horizonMesh.position.y = -0.05 + this.baseY;
    this.horizonMat.opacity = T.horizonOpacity * fade;
    this.horizonMesh.visible = fade > 0.01;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.remove(this.group);
    this.geo.dispose();
    for (const l of this.layers) {
      l.mat.dispose();
      l.tex.dispose();
    }
    this.horizonMat.dispose();
    this.horizonTex.dispose();
  }
}
