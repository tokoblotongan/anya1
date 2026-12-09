// Pengendali utama Level 1: renderer, kamera side-scrolling, sinkron logika → visual, event.
import * as THREE from "three";
import { CAMERA_TUNE, RENDER_TUNE, TERRAIN_TUNE } from "../levels/levelConfig";
import { LIGHT_COLORS, LIGHT_TUNE } from "../levels/lightTune";
import { type LoadedLevel, loadLevel } from "../levels/LevelLoader";
import { AmbientPatrols } from "./AmbientPatrols";
import { AnyaActorSlot } from "./AnyaActorSlot";
import { AtmosphereFX } from "./AtmosphereFX";
import type { AudioFX } from "./AudioFX";
import { CameraFeel } from "./CameraFeel";
import { ActorBlobs, resetContactShadows } from "./ContactShadows";
import { isHidden, searchlightSpotX, sentryEye, sentrySees } from "./Detection";
import type { InputControls } from "./InputControls";
import { Level1Logic } from "./Level1Logic";
import { InsidePostFX, postFxWanted } from "./InsidePostFX";
import { anyaLightSample, FlashlightRig, SearchlightRig } from "./LightRigs";
import { ListenerBag } from "./ListenerBag";
import { LookFX } from "./LookFX";
import { PerimeterPatrolFX } from "./PerimeterPatrolFX";
import { GuardSpriteView } from "./GuardSpriteView";
import { type ActorPose, DogProxy } from "./ProxyActors";
import { disposeScene } from "./SceneDispose";
import type { ViewInfo } from "./SegmentLook";
import { applyRendererShadows, setShadows } from "./ShadowKit";
import { type SpotSpec, SpotPool } from "./SpotPool";
import { urlParam } from "./UrlFlags";
import { ViewPolish } from "./ViewPolish";

export type SceneHooks = { setFade(v: number): void; setLit(v: number): void; onEnd(): void };

const STEP = 1 / 120;

export class Level1Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  readonly logic: Level1Logic;
  private loaded: LoadedLevel;
  private atmo: AtmosphereFX;
  private look: LookFX;
  private feel: CameraFeel;
  private polish: ViewPolish;
  private perimeter: PerimeterPatrolFX;
  private ambient: AmbientPatrols | null = null;
  private anya: AnyaActorSlot;
  private dog: DogProxy;
  private sentryViews: GuardSpriteView[] = [];
  private searchRigs: SearchlightRig[] = [];
  private flashRigs: FlashlightRig[] = [];
  private specs: SpotSpec[] = [];
  private pool: SpotPool;
  private blobs: ActorBlobs;
  private camX: number; private camY: number;
  private acc = 0; private last = 0; private stepDist = 0; private doorOpen = 0;
  private running = false;
  private endFade = -1;
  private fx: InsidePostFX | null = null;
  private view: ViewInfo = { camX: 0, camY: 0, playerX: 0, tanHalfW: 0.37, time: 0, bottomSlope: -0.286 };
  private tmpV = new THREE.Vector3();
  private listeners = new ListenerBag();
  private disposed = false;

  constructor(private host: HTMLElement, levelJson: unknown, private input: InputControls, private audio: AudioFX, private hooks: SceneHooks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, RENDER_TUNE.maxPixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    applyRendererShadows(this.renderer);
    host.appendChild(this.renderer.domElement);

    console.info(`[ANYA] terrain=${TERRAIN_TUNE.enabled ? "on" : "off"}`);
    this.loaded = loadLevel(levelJson);
    const data = this.loaded.data;
    const pal = data.look.palette;
    this.logic = new Level1Logic(data);
    this.scene.add(this.loaded.root);
    this.atmo = new AtmosphereFX(this.scene, data, { depthStack: true, softRays: true, drips: true, dripFallbackX: 41.5 });
    this.look = new LookFX(this.scene, data, host);
    this.feel = new CameraFeel(data.spawn.x, data.spawn.y);
    this.polish = new ViewPolish(this.scene, data);
    this.perimeter = new PerimeterPatrolFX(this.scene, pal.rimLightBlueHex);
    if (urlParam("ambient") !== "off" && data.ambient?.enabled !== false) {
      this.ambient = new AmbientPatrols(this.scene, pal.rimLightBlueHex);
    }
    this.pool = new SpotPool(this.scene, LIGHT_TUNE.maxSpotLights);
    this.blobs = new ActorBlobs(this.scene, data.sentries.length, this.logic.terrain);

    this.anya = new AnyaActorSlot(this.scene, pal.playerAccentHex, pal.rimLightBlueHex, data.player, () => {
      if (!this.running && !this.disposed) { this.syncVisuals(0); this.renderStill(); }
    });
    this.dog = new DogProxy(pal.keyLightColdHex);
    setShadows(this.dog.root, true, false);
    this.scene.add(this.dog.root);
    for (const l of data.searchlights) {
      const rig = new SearchlightRig(l, this.loaded.lampHeads.get(l.id)!, LIGHT_COLORS.beamCyan);
      this.searchRigs.push(rig);
      this.specs.push(rig.spec);
      this.scene.add(rig.group);
    }
    for (const s of data.sentries) {
      const v = new GuardSpriteView(pal.rimLightBlueHex);
      this.sentryViews.push(v);
      const f = new FlashlightRig(s, pal.keyLightColdHex);
      this.flashRigs.push(f);
      this.specs.push(f.spec);
      this.scene.add(v.root, f.group);
    }
    this.camX = data.spawn.x;
    this.camY = data.spawn.y;
    this.listeners.on(window, "resize", () => this.resize());
    this.resize();
    this.updateCamera(0);
    this.syncVisuals(0);
    if (postFxWanted()) {
      const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
      InsidePostFX.create(this.renderer, this.scene, this.camera, w, h).then((f) => {
        if (this.disposed) f?.dispose();
        else this.fx = f;
      });
    }
  }

  resize(): void {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h);
    this.fx?.setSize(w, h);
    const aspect = w / h;
    const viewH = Math.min(this.loaded.data.look.cameraFollow.viewWidthM / aspect, CAMERA_TUNE.maxViewHeightM);
    this.polish.resize(viewH * aspect, viewH);
    this.camera.aspect = aspect;
    this.camera.fov = (2 * Math.atan(viewH / 2 / CAMERA_TUNE.distance) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running || this.disposed) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  renderStill(): void {
    if (this.disposed) return;
    this.updateCamera(1);
    this.polish.update(0.016, 0, this.camX, this.logic.player.x);
    this.look.update(0.016, this.camera, 0, this.camX, {});
    this.syncLights();
    this.atmo.update(0.016, this.camX, this.camY + 2, performance.now() / 1000, false, this.updateView());
    this.renderer.render(this.scene, this.camera);
  }

  private syncLights(): void {
    const p = this.logic.player;
    this.atmo.follow(p.x, p.y);
    this.pool.assign(this.specs, p.x);
  }

  private updateView(): ViewInfo {
    const c = this.camera, v = this.view;
    c.updateMatrixWorld();
    const th = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    this.tmpV.set(0, -1, 0.5).unproject(c).sub(c.position);
    v.camX = c.position.x;
    v.camY = c.position.y;
    v.playerX = this.logic.player.x;
    v.tanHalfW = th * c.aspect;
    v.time = this.logic.time;
    v.bottomSlope = this.tmpV.y / -this.tmpV.z;
    return v;
  }

  private frame(dt: number): void {
    let inp = this.input.read();
    this.acc += dt;
    while (this.acc >= STEP) {
      this.logic.step(STEP, inp);
      inp = { ...inp, jumpPressed: false, actionPressed: false };
      this.acc -= STEP;
    }
    this.handleEvents(inp.run);
    this.updateCamera(dt);
    this.syncVisuals(dt);
    this.syncLights();
    this.atmo.update(dt, this.camX, this.camY + 2, this.logic.time, this.logic.alarm, this.updateView());
    const L = this.logic;
    const crateX = L.crates[0]?.x0 ?? 106;
    const fog = this.scene.fog as THREE.FogExp2 | null;
    this.perimeter.update(dt, L.time, L.player.x, L.player.y, L.player.grounded, crateX, this.audio, {
      camX: this.camera.position.x, camZ: this.camera.position.z, fogColor: fog?.color, fogDensity: fog?.density ?? 0,
    });
    this.ambient?.update(dt, { camX: this.camera.position.x, camZ: this.camera.position.z, fogColor: fog?.color, fogDensity: fog?.density ?? 0 });
    this.look.update(dt, this.camera, L.time, this.camX, L.lightOn);
    this.polish.update(dt, L.time, this.camX, L.player.x);
    const cage = this.loaded.data.props.find((p) => p.interactable === "rescueDog")!;
    this.audio.tickBarkHint(dt, Math.abs(L.player.x - cage.x), L.dog.free);
    this.hooks.setLit(Math.min(1, L.lit));
    if (this.endFade >= 0) {
      this.endFade += dt / 2.5;
      this.hooks.setFade(Math.min(1, this.endFade));
      if (this.endFade >= 1.2) { this.running = false; this.hooks.onEnd(); }
    } else this.hooks.setFade(L.fade);
    if (this.fx) this.fx.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private handleEvents(run: boolean): void {
    const L = this.logic;
    const a = this.audio;
    for (const e of L.events) {
      if (e === "caught") a.caught();
      else if (e === "drown") a.splash();
      else if (e === "checkpoint") a.checkpoint();
      else if (e === "rescueStart") { a.rescue(); this.anya.setLeashVisible(false); }
      else if (e === "alarm") a.setAlarm(true);
      else if (e === "gateUnlock") a.gate(false);
      else if (e === "gateClosed") { a.gate(true); a.setAlarm(false); }
      else if (e === "levelEnd") this.endFade = 0;
      else if (e === "land") a.step(false);
    }
    L.events.length = 0;
    const p = L.player;
    if (p.grounded && !p.climb) {
      this.stepDist += Math.abs(p.vx) / 60;
      const stride = p.pose === "stand" ? (run ? 0.75 : 0.55) : 0.45;
      if (this.stepDist > stride) { this.stepDist = 0; a.step(p.pose !== "stand"); }
    }
  }

  private syncVisuals(dt: number): void {
    const L = this.logic;
    const p = L.player;
    const groundY = TERRAIN_TUNE.enabled ? L.terrain.groundY(p.x) : 0;
    const poseH = p.pose === "crawl" ? 0.6 : p.pose === "crouch" ? 0.85 : 1.36;
    const ls = anyaLightSample(
      p.x, p.y, poseH, isHidden(p, this.loaded.data.props), L.lit,
      L.sentries, this.loaded.data.searchlights, L.lightOn, this.loaded.lampHeads, L.time,
      searchlightSpotX, sentryEye, LIGHT_TUNE.moonOffset,
    );
    const fog = this.scene.fog as THREE.FogExp2 | null;
    const pose: ActorPose = {
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, pose: p.pose, grounded: p.grounded,
      sliding: p.sliding, pushing: p.pushing, climbing: !!p.climb, frozen: p.frozen > 0,
      groundSlope: L.terrain.slopeAt(p.x), groundY, playerZ: 0,
      camX: this.camera.position.x, camZ: this.camera.position.z,
      flashHit: ls.flashHit, lightDirX: ls.lightDirX, lightDirY: ls.lightDirY,
      fogColor: fog?.color, fogDensity: fog?.density ?? 0, fogK: LIGHT_TUNE.actorFogK,
    };
    this.anya.update(pose, dt);
    this.blobs.anya(p.x, p.y, p.grounded, !!p.climb, p.pose === "crawl");
    const d = L.dog;
    const nearCage = !d.free && Math.abs(p.x - d.x) < 6;
    this.dog.update({
      x: d.x, y: d.y, vx: d.free ? d.vx : 0, facing: d.free ? d.facing : (p.x < d.x ? -1 : 1),
      pose: d.crawl ? "crawl" : "stand", grounded: true, pushing: false, climbing: false,
      frozen: nearCage || (p.frozen > 0 && d.free),
    }, dt);
    this.blobs.dog(d.x, d.y);
    for (const c of L.crates) this.loaded.crates.get(c.id)?.position.set(c.x0, c.y0, 0);
    const gate = this.loaded.gate;
    if (gate) {
      const g = this.loaded.data.props.find((x) => x.kind === "gate")!;
      gate.userData.slab.position.y = L.gateOpen * (g.h - 0.2);
      gate.userData.symbol.material.color.set(d.free ? "#7CFFB8" : "#6FE3FF");
    }
    if (this.loaded.cageDoor) {
      this.doorOpen += ((d.free ? 1 : 0) - this.doorOpen) * Math.min(1, dt * 4);
      this.loaded.cageDoor.rotation.y = -this.doorOpen * 1.7;
    }
    this.loaded.data.searchlights.forEach((l, i) => this.searchRigs[i].update(searchlightSpotX(l, L.time), L.lightOn[l.id], dt));
    L.sentries.forEach((s, i) => {
      const v = this.sentryViews[i];
      v.update({
        x: s.x, y: s.def.walkwayY, z: -0.4, dir: s.dir, wait: s.wait, lit: L.lit,
        alertActive: sentrySees(s, p, poseH, L.hidden), fogColor: fog?.color, fogDensity: fog?.density ?? 0,
      }, dt);
      this.flashRigs[i].update(sentryEye(s), s.dir, Math.min(1, L.lit), v.getTorchWorldPos(this.tmpV));
      this.blobs.sentry(i, s.x, s.def.walkwayY);
    });
  }

  private updateCamera(dt: number): void {
    const p = this.logic.player;
    const cf = this.loaded.data.look.cameraFollow;
    this.feel.update(dt, p.x, p.y, p.vx, p.facing, cf.lookAheadM);
    this.camX = this.feel.x;
    this.camY = this.feel.y;
    this.feel.breath(this.logic.time);
    const { minX, maxX } = this.loaded.data.bounds;
    const cx = Math.max(minX + 5, Math.min(maxX - 5, this.camX)) + this.feel.bx;
    const lookY = this.camY + CAMERA_TUNE.lookAtAbovePlayer + this.feel.by;
    const sh = this.polish.camShift(dt, lookY, cx, this.logic.sentries);
    this.camera.position.set(cx, this.camY + CAMERA_TUNE.heightAbovePlayer + 0.4 + this.feel.by - sh, CAMERA_TUNE.distance);
    this.camera.lookAt(cx, lookY - sh, 0);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    this.listeners.removeAll();
    this.fx?.dispose();
    this.fx = null;
    this.look.dispose();
    this.polish.dispose();
    this.blobs.dispose();
    this.perimeter.dispose();
    this.ambient?.dispose(); this.ambient = null;
    this.audio.dispose();
    this.anya.dispose();
    this.sentryViews.forEach((v) => v.dispose());
    disposeScene(this.scene);
    resetContactShadows();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
