// Entry-point Character Lab 2.5D Ortho (128 ppm): dapat dimuat dari main.ts maupun character-lab/index.html.
import * as THREE from "three";
import type { ActorPose } from "../src/scenes/ProxyActors";
import { AnyaSpriteView, type LabAnimName } from "./AnyaSpriteView";
import { createLabUI, type LabState } from "./labPanel";

const PPM = 128;

export function mountCharacterLab(host: HTMLElement, opts?: { onExit?: () => void }): () => void {
  const state: LabState = {
    pose: "idle",
    facing: 1,
    autoMove: false,
    slopeDeg: 0,
    rim: 0.85,
    ink: 1.2,
    lift: 3.35,
    flashlight: true,
    showGround: true,
    showStand: true,
    showFence: true,
  };

  let framePaused = false;
  let anyaX = 0;
  let timeSec = 0;
  let rafId = 0;

  const anyaView = new AnyaSpriteView((ready) => ui.setTextureStatus(ready));
  const ui = createLabUI(host, state, {
    onChange: () => {
      groundLine.visible = state.showGround;
      standLine.visible = state.showStand;
      fenceLine.visible = state.showFence;
      beamGroup.visible = state.flashlight;
      if (!state.autoMove) anyaX = 0;
    },
    onNudge: (dx, dy) => anyaView.nudgeCurrentFrame(dx, dy),
    onResetNudge: () => anyaView.resetNudges(false),
    onStepFrame: (d) => { framePaused = true; anyaView.stepFrame(d); },
    onToggleFramePause: () => { framePaused = !framePaused; anyaView.setFramePaused(framePaused); },
    onCopyJson: async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(anyaView.exportPatchedAnims(), null, 2));
        return true;
      } catch {
        return false;
      }
    },
    onExit: opts?.onExit,
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  ui.stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, -20, 40);
  camera.position.set(0, 0.82, 10);
  camera.lookAt(0, 0.82, 0);

  const groundFill = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ color: "#071019" }));
  groundFill.position.set(0, -2, -0.1);
  const groundLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-8, 0, 0.02), new THREE.Vector3(8, 0, 0.02)]),
    new THREE.LineBasicMaterial({ color: "#5E819D" }),
  );
  const groundGroup = new THREE.Group();
  groundGroup.add(groundFill, groundLine);
  scene.add(groundGroup);

  const mkGuide = (y: number, hex: string) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.5, y, 0.04), new THREE.Vector3(4.5, y, 0.04)]);
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: hex, dashSize: 0.14, gapSize: 0.09, transparent: true, opacity: 0.85 }));
    l.computeLineDistances();
    return l;
  };
  const standLine = mkGuide(1.36, "#CBEAF8");
  const fenceLine = mkGuide(0.62, "#E06C65");
  scene.add(standLine, fenceLine);

  // Penanda sumbu pivot kaki (x = anyaX, y = 0) untuk cek simetri ox/oy saat flip kiri/kanan
  const pivotTick = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.07, 0.05), new THREE.Vector3(0, 0.09, 0.05)]),
    new THREE.LineBasicMaterial({ color: "#7FB4E0", transparent: true, opacity: 0.7 }),
  );
  scene.add(pivotTick);

  const beamGroup = new THREE.Group();
  beamGroup.position.set(2.9, 2.35, -0.4);
  const coneGeo = new THREE.ConeGeometry(1.1, 6.2, 24, 1, true);
  coneGeo.translate(0, -3.1, 0);
  const beamMesh = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({ color: "#7FB4E0", transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  const headHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 16),
    new THREE.MeshBasicMaterial({ color: "#CBEAF8", transparent: true, opacity: 0.8 }),
  );
  beamGroup.add(beamMesh, headHalo);
  scene.add(beamGroup);
  scene.add(anyaView.root);

  const resize = () => {
    const w = ui.stage.clientWidth || window.innerWidth;
    const h = ui.stage.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.left = -w / (2 * PPM);
    camera.right = w / (2 * PPM);
    camera.top = h / (2 * PPM);
    camera.bottom = -h / (2 * PPM);
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const speedMap: Record<LabAnimName, number> = {
    idle: 0, walk: 2.2, run: 4.4, crouch: 0, crawl: 1.05, jump: 2.6, push: 1.15, climb: 0,
  };

  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    timeSec += dt;

    const activePose: LabAnimName = state.autoMove && (state.pose === "idle" || state.pose === "crouch") ? "walk" : state.pose;
    const vx = speedMap[activePose] * state.facing;
    if (state.autoMove && vx !== 0) {
      anyaX += vx * dt;
      if (anyaX > 2.15) { anyaX = 2.15; state.facing = -1; }
      else if (anyaX < -2.15) { anyaX = -2.15; state.facing = 1; }
    }

    const slopeRad = (state.slopeDeg * Math.PI) / 180;
    const slopeTan = Math.tan(slopeRad);
    groundGroup.rotation.z = slopeRad;
    standLine.rotation.z = slopeRad;
    fenceLine.rotation.z = slopeRad;

    const jumpCycle = (timeSec * 1.15) % 1;
    const jumpY = activePose === "jump" ? Math.max(0, 4 * jumpCycle * (1 - jumpCycle) * 0.92) : 0;
    const baseY = anyaX * slopeTan + jumpY;
    pivotTick.position.set(anyaX, anyaX * slopeTan, 0);

    const sweepAngle = -0.82 + Math.sin(timeSec * 0.95) * 0.34;
    beamGroup.rotation.z = sweepAngle;
    const lightDirX = state.flashlight ? Math.cos(sweepAngle + Math.PI * 0.5) * 1.4 + 0.35 : 0.75;

    const actorPose: ActorPose = {
      x: anyaX,
      y: baseY,
      vx,
      facing: state.facing,
      pose: activePose === "crawl" ? "crawl" : activePose === "crouch" ? "crouch" : "stand",
      grounded: activePose !== "jump" || jumpY < 0.02,
      pushing: activePose === "push",
      climbing: activePose === "climb",
      frozen: false,
      groundSlope: slopeTan,
    };

    anyaView.setVisualParams(state.rim, state.ink, lightDirX, state.lift);
    anyaView.update(actorPose, dt);
    ui.updateInfo(anyaView.getActiveFrameInfo());
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
    anyaView.dispose();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
    ui.destroy();
  };
}

if (typeof document !== "undefined" && document.getElementById("stage") && !document.getElementById("game")) {
  mountCharacterLab(document.getElementById("stage")!);
}
