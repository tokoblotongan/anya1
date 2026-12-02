// Pengendali utama Level 1: renderer, kamera side-scrolling, sinkron logika → visual, event.
import * as THREE from "three";
import { CAMERA_TUNE, RENDER_TUNE } from "../levels/levelConfig";
import { type LoadedLevel, loadLevel } from "../levels/LevelLoader";
import { AtmosphereFX } from "./AtmosphereFX";
import type { AudioFX } from "./AudioFX";
import { searchlightSpotX, sentryEye } from "./Detection";
import type { InputControls } from "./InputControls";
import { Level1Logic } from "./Level1Logic";
import { InsidePostFX, postFxWanted } from "./InsidePostFX";
import { FlashlightRig, SearchlightRig } from "./LightRigs";
import { AnyaProxy, buildSentry, DogProxy } from "./ProxyActors";
import type { ViewInfo } from "./SegmentLook";

export type SceneHooks = {
  setFade(v: number): void;
  setLit(v: number): void;
  onEnd(): void;
};

const STEP = 1 / 120;

const isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export class Level1Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  readonly logic: Level1Logic;
  private loaded: LoadedLevel;
  private atmo: AtmosphereFX;
  private anya: AnyaProxy;
  private dog: DogProxy;
  private sentryViews: THREE.Group[] = [];
  private searchRigs: SearchlightRig[] = [];
  private flashRigs: FlashlightRig[] = [];
  private camX: number;
  private camY: number;
  private acc = 0;
  private last = 0;
  private stepDist = 0;
  private doorOpen = 0;
  private running = false;
  private frameId = 0;
  private endFade = -1;
  private fx: InsidePostFX | null = null;
  private view: ViewInfo = { camX: 0, camY: 0, playerX: 0, tanHalfW: 0.37, time: 0, bottomSlope: -0.286 };
  private tmpV = new THREE.Vector3();
  private onResize = () => this.resize();

  constructor(private host: HTMLElement, levelJson: unknown, private input: InputControls, private audio: AudioFX, private hooks: SceneHooks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(devicePixelRatio, RENDER_TUNE.maxPixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    host.appendChild(this.renderer.domElement);

    this.loaded = loadLevel(levelJson);
    const data = this.loaded.data;
    const pal = data.look.palette;
    this.logic = new Level1Logic(data);
    this.scene.add(this.loaded.root);
    this.atmo = new AtmosphereFX(this.scene, data);

    this.anya = new AnyaProxy(pal.playerAccentHex, pal.rimLightBlueHex);
    this.dog = new DogProxy(pal.keyLightColdHex);
    this.scene.add(this.anya.root, this.dog.root);
    for (const l of data.searchlights) {
      const rig = new SearchlightRig(l, this.loaded.lampHeads.get(l.id)!, pal.keyLightColdHex);
      this.searchRigs.push(rig);
      this.scene.add(rig.group);
    }
    for (const s of data.sentries) {
      const v = buildSentry(pal.rimLightBlueHex);
      this.sentryViews.push(v);
      const f = new FlashlightRig(s, pal.keyLightColdHex);
      this.flashRigs.push(f);
      this.scene.add(v, f.group);
    }
    this.camX = data.spawn.x;
    this.camY = data.spawn.y;
    addEventListener("resize", this.onResize);
    this.resize();
    this.syncVisuals(0);
    if (postFxWanted() && !isSoftwareGl) {
      const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
      InsidePostFX.create(this.renderer, this.scene, this.camera, w, h).then((f) => (this.fx = f));
    }
  }

  resize(): void {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    this.renderer.setSize(w, h);
    this.fx?.setSize(w, h);
    const aspect = w / h;
    const viewH = Math.min(this.loaded.data.look.cameraFollow.viewWidthM / aspect, CAMERA_TUNE.maxViewHeightM);
    this.camera.aspect = aspect;
    this.camera.fov = (2 * Math.atan(viewH / 2 / CAMERA_TUNE.distance) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      this.frame(dt);
      if (!this.running) return;
      if (isSoftwareGl) this.afterDraw(() => loop(performance.now()));
      else this.frameId = requestAnimationFrame(loop);
    };
    this.frameId = requestAnimationFrame(loop);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    removeEventListener("resize", this.onResize);
    this.renderer.dispose();
  }

  /** Render satu frame statis (untuk layar judul). Kamera dihitung dulu agar lapisan depth memakai posisi yang benar. */
  renderStill(): void {
    this.updateCamera(1);
    this.atmo.update(0.016, this.camX, this.camY + 2, performance.now() / 1000, false, this.updateView());
    this.renderer.render(this.scene, this.camera);
  }

  /** Info pandang kamera untuk lapisan kedalaman (objek dipakai ulang, tanpa alokasi per frame). */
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
    this.syncVisuals(dt);
    this.updateCamera(dt);
    this.atmo.update(dt, this.camX, this.camY + 2, this.logic.time, this.logic.alarm, this.updateView());
    const L = this.logic;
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
    this.anya.update({
      x: p.x, y: p.y, vx: p.vx, facing: p.facing, pose: p.pose, grounded: p.grounded,
      pushing: p.pushing, climbing: !!p.climb, frozen: p.frozen > 0,
    }, dt);
    const d = L.dog;
    const nearCage = !d.free && Math.abs(p.x - d.x) < 6;
    this.dog.update({
      x: d.x, y: d.y, vx: d.free ? d.vx : 0, facing: d.free ? d.facing : (p.x < d.x ? -1 : 1),
      pose: d.crawl ? "crawl" : "stand", grounded: true, pushing: false, climbing: false,
      frozen: nearCage || (p.frozen > 0 && d.free),
    }, dt);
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
      const walking = s.wait <= 0;
      v.position.set(s.x, s.def.walkwayY + (walking ? Math.abs(Math.sin(L.time * 5)) * 0.03 : 0), -0.4);
      v.rotation.y += ((s.dir > 0 ? Math.PI / 2 : -Math.PI / 2) - v.rotation.y) * Math.min(1, dt * 6);
      this.flashRigs[i].update(sentryEye(s), s.dir, Math.min(1, L.lit));
    });
  }

  private updateCamera(dt: number): void {
    const p = this.logic.player;
    const cf = this.loaded.data.look.cameraFollow;
    const tx = p.x + p.facing * cf.lookAheadM;
    const ty = Math.max(0, p.y * 0.7);
    const k = Math.min(1, dt * CAMERA_TUNE.followLerp);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const { minX, maxX } = this.loaded.data.bounds;
    const cx = Math.max(minX + 5, Math.min(maxX - 5, this.camX));
    this.camera.position.set(cx, this.camY + CAMERA_TUNE.heightAbovePlayer + 0.4, CAMERA_TUNE.distance);
    this.camera.lookAt(cx, this.camY + CAMERA_TUNE.lookAtAbovePlayer, 0);
  }
}
