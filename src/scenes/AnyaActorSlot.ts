// Pengelola slot visual Anya: sprite 2D sebagai bawaan, ?sprite=0 memakai proksi 3D, fallback otomatis bila atlas gagal.
import * as THREE from "three";
import { ANYA_SPRITE_TUNE } from "../levels/levelConfig";
import { LIGHT_TUNE } from "../levels/lightTune";
import type { PlayerDimensions } from "../levels/LevelSchema";
import { AnyaSpriteView } from "./AnyaSpriteView";
import { type ActorPose, AnyaProxy } from "./ProxyActors";
import { setShadows } from "./ShadowKit";
import { urlParam } from "./UrlFlags";

export class AnyaActorSlot {
  readonly proxy: AnyaProxy;
  private sprite: AnyaSpriteView | null = null;
  private disposed = false;
  private warnedFallback = false;

  constructor(
    private scene: THREE.Scene,
    accentHex: string,
    rimHex: string,
    dims: PlayerDimensions,
    onReady?: () => void,
  ) {
    this.proxy = new AnyaProxy(accentHex, rimHex, dims);
    setShadows(this.proxy.root, true, false);
    this.scene.add(this.proxy.root);

    const sp = urlParam("sprite");
    if (sp !== "0") {
      this.proxy.root.visible = false;
      this.sprite = new AnyaSpriteView((ready) => {
        if (this.disposed) return;
        if (ready) {
          onReady?.();
          return;
        }
        if (!this.warnedFallback) {
          this.warnedFallback = true;
          console.warn("[ANYA] gagal memuat atlas sprite, kembali ke proksi 3D");
        }
        if (this.sprite) {
          this.scene.remove(this.sprite.root);
          this.sprite.dispose();
          this.sprite = null;
        }
        this.proxy.root.visible = true;
        onReady?.();
      }, {
        rimHex: ANYA_SPRITE_TUNE.rimHex,
        rim: ANYA_SPRITE_TUNE.ANYA_RIM,
        ink: ANYA_SPRITE_TUNE.ANYA_INK,
        lift: ANYA_SPRITE_TUNE.ANYA_LIFT,
        fogK: LIGHT_TUNE.actorFogK,
      });
      setShadows(this.sprite.root, true, false);
      this.scene.add(this.sprite.root);
    }
  }

  setLeashVisible(v: boolean): void {
    this.proxy.setLeashVisible(v);
  }

  update(pose: ActorPose, dt: number): void {
    if (this.disposed) return;
    (this.sprite ?? this.proxy).update(pose, dt);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sprite?.dispose();
    this.sprite = null;
  }
}
