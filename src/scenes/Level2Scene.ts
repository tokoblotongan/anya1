// Orkestrator Level 2: kamera, Anya sprite 2D, Boku (DogProxy + peluk + denyut kalung), pemindai, dekor, puzzle.
import * as THREE from "three";
import { CAMERA_TUNE, RENDER_TUNE } from "../levels/levelConfig";
import { LIGHT_TUNE } from "../levels/lightTune";
import { POLISH_TUNE } from "../levels/polishTune";
import { type LoadedLevel, loadLevel } from "../levels/LevelLoader";
import { registerLv2PropBuilders } from "../levels/PropBuildersLv2";
import { AnyaActorSlot } from "./AnyaActorSlot";
import { AtmosphereFX } from "./AtmosphereFX";
import type { AudioFX } from "./AudioFX";
import { BokuPulse } from "./BokuPulse";
import { CameraFeel } from "./CameraFeel";
import { blob, resetContactShadows } from "./ContactShadows";
import { DecorBuilder } from "./DecorBuilder";
import { ensureFilmOverlay } from "./FilmOverlay";
import type { InputControls } from "./InputControls";
import { InsidePostFX, postFxWanted } from "./InsidePostFX";
import { bokuVentZ, buildLevel2AnyaPose, buildLevel2Tunnel, initLevel2Renderer, syncLevel2Blobs, syncLevel2Puzzles } from "./Level2Build";
import { Level2Input } from "./Level2Input";
import { Level2Lights } from "./Level2Lights";
import { Level2Logic } from "./Level2Logic";
import type { SceneHooks } from "./Level1Scene";
import { ListenerBag } from "./ListenerBag";
import { DogProxy } from "./ProxyActors";
import { ScannerView } from "./ScannerView";
import { disposeScene } from "./SceneDispose";
import { blendedLook, segmentWeights, type ViewInfo } from "./SegmentLook";
import { applyRendererShadows, setShadows, shadowTier } from "./ShadowKit";

const STEP = 1 / 120;

export class Level2Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  readonly logic: Level2Logic;
  private loaded: LoadedLevel;
  private atmo: AtmosphereFX;
  private lights: Level2Lights;
  private feel: CameraFeel;
  private anya: AnyaActorSlot;
  private dog: DogProxy;
  private pulse: BokuPulse;
  private scannerView: ScannerView;
  private decor: DecorBuilder | null = null;
  private anyaBlob: THREE.Mesh;
  private bokuBlob: THREE.Mesh;
  private lv2Input: Level2Input;
  private camX: number; private camY: number; private viewH = 8;
  private acc = 0; private last = 0; private stepDist = 0;
  private running = false; private endFade = -1;
  private fx: InsidePostFX | null = null;
  private w: number[] = [];
  private view: ViewInfo = { camX: 0, camY: 0, playerX: 0, tanHalfW: 0.37, time: 0, bottomSlope: -0.286 };
  private listeners = new ListenerBag();
  private disposed = false;

  constructor(private host: HTMLElement, levelJson: unknown, private input: InputControls, private audio: AudioFX, private hooks: SceneHooks) {
    this.renderer = initLevel2Renderer(host, RENDER_TUNE.maxPixelRatio);
    applyRendererShadows(this.renderer);
    registerLv2PropBuilders();
    this.loaded = loadLevel(levelJson);
    const data = this.loaded.data, pal = data.look.palette;
    this.logic = new Level2Logic(data);
    this.scene.add(this.loaded.root);
    this.atmo = new AtmosphereFX(this.scene, data, { depthStack: false, softRays: false, drips: false, alarmXs: null });
    this.feel = new CameraFeel(data.spawn.x, data.spawn.y);
    buildLevel2Tunnel(this.scene, data.bounds.minX, data.bounds.maxX);
    this.lights = new Level2Lights(this.scene);
    const decorDisabled = new URLSearchParams(location.search).get("decor") === "0";
    if (data.decor && !decorDisabled) {
      this.decor = new DecorBuilder(this.scene, data);
    }
    ensureFilmOverlay(host);
    this.lv2Input = new Level2Input(host);
    this.anyaBlob = blob(LIGHT_TUNE.anyaBlob[0], LIGHT_TUNE.anyaBlob[1]);
    this.bokuBlob = blob(LIGHT_TUNE.dogBlob[0], LIGHT_TUNE.dogBlob[1]);
    this.scene.add(this.anyaBlob, this.bokuBlob);
    this.anya = new AnyaActorSlot(this.scene, pal.playerAccentHex, pal.rimLightBlueHex, data.player, () => {
      if (!this.running && !this.disposed) { this.syncVisuals(0); this.renderStill(); }
    });
    this.anya.setLeashVisible(false);
    this.dog = new DogProxy(pal.rimLightBlueHex);
    setShadows(this.dog.root, true, false);
    this.scene.add(this.dog.root);
    this.pulse = new BokuPulse(this.scene, this.dog.root);
    this.scannerView = new ScannerView(this.scene, this.logic.scanners.items);
    this.camX = data.spawn.x; this.camY = data.spawn.y;
    this.listeners.on(window, "resize", () => this.resize());
    this.resize(); this.updateCamera(0); this.syncVisuals(0);
    if (postFxWanted()) {
      const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
      InsidePostFX.create(this.renderer, this.scene, this.camera, w, h).then((f) => (this.disposed ? f?.dispose() : (this.fx = f)));
    }
  }

  resize(): void {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h); this.fx?.setSize(w, h);
    const aspect = w / h;
    this.viewH = Math.min(this.loaded.data.look.cameraFollow.viewWidthM / aspect, CAMERA_TUNE.maxViewHeightM);
    this.camera.aspect = aspect;
    this.camera.fov = (2 * Math.atan(this.viewH / 2 / CAMERA_TUNE.distance) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true; this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running || this.disposed) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t; this.frame(dt); requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  renderStill(): void {
    if (this.disposed) return;
    this.updateCamera(1); this.syncVisuals(0);
    const p = this.logic.player;
    this.atmo.follow(p.x, p.y); this.lights.assign(p.x);
    this.atmo.update(0.016, this.camX, this.camY + 2, performance.now() / 1000, false, this.updateView());
    this.renderer.render(this.scene, this.camera);
  }

  private updateView(): ViewInfo {
    const c = this.camera, v = this.view;
    c.updateMatrixWorld();
    v.camX = c.position.x; v.camY = c.position.y; v.playerX = this.logic.player.x;
    v.tanHalfW = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * c.aspect; v.time = this.logic.time;
    return v;
  }

  private frame(dt: number): void {
    let inp = this.input.read();
    let sig = this.lv2Input.readSignals();
    this.acc += dt;
    while (this.acc >= STEP) {
      this.logic.step(STEP, inp, sig);
      inp = { ...inp, jumpPressed: false, actionPressed: false };
      sig = { whistlePressed: false, holdPressed: false, hugPressed: false };
      this.acc -= STEP;
    }
    this.handleEvents(inp.run); this.updateCamera(dt); this.syncVisuals(dt);
    const p = this.logic.player;
    this.atmo.follow(p.x, p.y); this.lights.assign(p.x);
    this.atmo.update(dt, this.camX, this.camY + 2, this.logic.time, false, this.updateView());
    this.hooks.setLit(0);
    if (this.endFade >= 0) {
      this.endFade += dt / 2.5; this.hooks.setFade(Math.min(1, this.endFade));
      if (this.endFade >= 1.2) { this.running = false; this.hooks.onEnd(); }
    } else this.hooks.setFade(this.logic.fade);
    if (this.fx) this.fx.render(); else this.renderer.render(this.scene, this.camera);
  }

  private handleEvents(run: boolean): void {
    const L = this.logic;
    for (const e of L.events) {
      if (e === "checkpoint") this.audio.checkpoint();
      else if (e === "drown") this.audio.splash();
      else if (e === "levelEnd") this.endFade = 0;
      else if (e === "land") this.audio.step(false);
    }
    L.events.length = 0;
    const p = L.player;
    if (p.grounded && !p.climb && L.caughtT < 0) {
      this.stepDist += Math.abs(p.vx) / 60;
      const stride = p.pose === "stand" ? (run ? 0.75 : 0.55) : 0.45;
      if (this.stepDist > stride) { this.stepDist = 0; this.audio.step(p.pose !== "stand"); }
    }
  }

  private syncVisuals(dt: number): void {
    const p = this.logic.player, b = this.logic.boku.state, fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) fog.density = blendedLook(this.loaded.data, segmentWeights(this.loaded.data, p.x, this.w)).fog;
    this.anya.update(buildLevel2AnyaPose(p, this.camera.position.x, this.camera.position.z, fog, LIGHT_TUNE.actorFogK), dt);
    const bz = b.mode === "hug" ? 0 : bokuVentZ(this.loaded, this.logic.puzzles, b.x);
    this.dog.update({
      x: b.x, y: b.y, vx: b.vx, facing: b.facing, pose: bz < 0 ? "crawl" : "stand",
      grounded: b.grounded, pushing: false, climbing: false, frozen: b.mode === "hold" || b.mode === "hug",
    }, dt);
    this.dog.root.position.z = bz;
    this.dog.root.updateMatrixWorld(true);
    this.pulse.update(this.logic.pulse);
    this.scannerView.update(this.logic.scanners.items, this.logic.pulse, this.logic.caughtT);
    this.decor?.update(this.logic.time, this.camX);
    syncLevel2Puzzles(this.loaded, this.logic.puzzles);
    syncLevel2Blobs(
      this.anyaBlob, this.bokuBlob, shadowTier() !== "off", p.x, p.y, p.pose === "crawl",
      b.x, b.y, bz, LIGHT_TUNE.anyaBlob, LIGHT_TUNE.jumpFadeM, LIGHT_TUNE.jumpShrink,
    );
    if (b.mode === "hug") this.bokuBlob.visible = false;
  }

  private updateCamera(dt: number): void {
    const p = this.logic.player, cf = this.loaded.data.look.cameraFollow;
    this.feel.update(dt, p.x, p.y, p.vx, p.facing, cf.lookAheadM);
    this.camX = this.feel.x; this.camY = this.feel.y; this.feel.breath(this.logic.time);
    const { minX, maxX } = this.loaded.data.bounds;
    const cx = Math.max(minX + 5, Math.min(maxX - 5, this.camX)) + this.feel.bx;
    const lookY = this.camY + CAMERA_TUNE.lookAtAbovePlayer + this.feel.by;
    const sh = CAMERA_TUNE.lookAtAbovePlayer - (POLISH_TUNE.footScreenFrac - 0.5) * this.viewH;
    this.camera.position.set(cx, this.camY + CAMERA_TUNE.heightAbovePlayer + 0.4 + this.feel.by - sh, CAMERA_TUNE.distance);
    this.camera.lookAt(cx, lookY - sh, 0);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.running = false;
    this.listeners.removeAll(); this.lv2Input.dispose();
    this.decor?.dispose(); this.decor = null;
    this.pulse.dispose(); this.scannerView.dispose();
    this.fx?.dispose(); this.fx = null;
    this.audio.dispose(); this.anya.dispose();
    disposeScene(this.scene); resetContactShadows();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
