// Pintu tunggal Prompt 3: hujan + pantulan genangan + overlay film. Level1Scene cukup memanggil ini.
import type * as THREE from "three";
import type { LevelData } from "../levels/LevelSchema";
import { ensureFilmOverlay } from "./FilmOverlay";
import { PuddleFX } from "./PuddleFX";
import { RainLayers } from "./RainLayers";

export class LookFX {
  private rain: RainLayers;
  private puddles: PuddleFX;

  constructor(scene: THREE.Scene, level: LevelData, host: HTMLElement) {
    this.rain = new RainLayers(scene, level);
    this.puddles = new PuddleFX(scene, level);
    ensureFilmOverlay(host);
  }

  /** Panggil SETELAH kamera diperbarui pada frame itu. */
  update(dt: number, camera: THREE.PerspectiveCamera, time: number, camX: number, lightOn: Record<string, boolean>): void {
    this.rain.update(dt, camera, camX);
    this.puddles.update(dt, time, camX, lightOn);
  }

  /** Overlay film sengaja tidak dibuang: dipakai ulang lewat id agar tidak menumpuk saat replay. */
  dispose(): void {
    this.rain.dispose();
    this.puddles.dispose();
  }
}
