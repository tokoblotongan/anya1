// Dekor bayangan palsu per prop/platform: contact blob + gradien AO. Koordinat lokal prop (origin = sudut kiri-bawah).
import * as THREE from "three";
import type { LevelPlatform, LevelProp } from "../levels/LevelSchema";
import { LIGHT_TUNE as T } from "../levels/lightTune";
import { aoPlane } from "./AoKit";
import { blob, blobBase } from "./ContactShadows";

const GY = 0.02;
const put = (o: THREE.Object3D, m: THREE.Object3D, x: number, y: number, z: number): void => {
  m.position.set(x, y, z);
  o.add(m);
};

export function decorateProp(o: THREE.Object3D, p: LevelProp): void {
  const b = blobBase();
  switch (p.kind) {
    case "truck": {
      const clear = p.crawlUnderClearance ?? 0.75;
      put(o, blob(p.w * 0.98, 2.6, T.underTruckOpacity), p.w / 2, GY, -0.25); // lantai kolong
      put(o, aoPlane("top", p.w - 0.4, clear, 0.6), p.w / 2, clear / 2, -1.3); // tirai gelap di bawah sasis
      break;
    }
    case "crate":
      if (p.pushable) put(o, blob(p.w * 1.1, 1.3, b), p.w / 2, GY, 0);
      else put(o, blob(p.w * 1.2, 1.7, b), p.w * 0.55, GY, 0.75);
      break;
    case "barrel": {
      const n = Math.max(1, Math.round(p.w / 0.72));
      for (let i = 0; i < n; i++) put(o, blob(0.95, 0.95, b), 0.36 + i * 0.7, GY, 0.75);
      break;
    }
    case "sack_pile":
      put(o, blob(p.w * 1.1, 1.3, b), p.w / 2, GY, 0.75);
      break;
    case "poster_post":
      put(o, blob(0.5, 0.5, b), 0.15, GY, -0.6);
      break;
    case "fence_gap":
      for (const z of [-3.8, -0.7, 0.7, 2.2]) put(o, blob(0.45, 0.45, b), 0.15, GY, z); // pangkal tiang
      break;
    case "tower":
      for (const x of [0.1, p.w - 0.1]) put(o, blob(0.7, 1.8, b), x, GY, -2.9);
      break;
    case "quarantine_cage":
      put(o, blob(p.w * 1.2, 1.5, b), p.w / 2, GY, -0.4);
      break;
    case "gate":
      put(o, blob(p.w * 1.3, 2.4, b), p.w / 2, GY, -0.4);
      break;
    case "drain":
      put(o, blob(p.w + 1.2, 1.8, T.underTruckOpacity), p.w / 2, GY, 0.9); // mulut parit gelap
      break;
    case "warehouse": {
      put(o, aoPlane("base", p.w, 1.6), p.w / 2, 0.8, -3.44); // pangkal dinding belakang
      put(o, aoPlane("top", p.w, 1.0), p.w / 2, p.h - 0.5, -3.44); // sambungan plafon
      put(o, aoPlane("left", 3, p.h), 1.5, p.h / 2, -3.44);
      put(o, aoPlane("right", 3, p.h), p.w - 1.5, p.h / 2, -3.44);
      put(o, blob(2.2, 2.6, 0.6), p.w - 0.9, GY, 0); // ambang pintu keluar
      break;
    }
    case "bunker":
      put(o, aoPlane("base", p.w, 1.6), p.w / 2 + 0.5, 0.8, -2.74);
      put(o, aoPlane("top", p.w, 1.0), p.w / 2 + 0.5, p.h - 0.5, -2.74);
      put(o, blob(1.9, 1.4, b), 0.6, GY, -2.4); // pilar bingkai
      break;
    default:
      break;
  }
}

export function decoratePlatform(o: THREE.Object3D, pl: LevelPlatform): void {
  if (pl.kind === "roof" && pl.y === 0) put(o, aoPlane("base", pl.w, 1.2), pl.w / 2, 0.6, 1.215); // kaki dinding atap
}
