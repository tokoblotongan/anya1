// Entry-point Character Lab 2.5D Ortho (128 ppm): kerucut senter terklip di y=0 + pendar lantai + sakelar main.ts.
import * as THREE from "three";
import type { ActorPose } from "../src/scenes/ProxyActors";
import { AnyaSpriteView, type LabAnimName } from "./AnyaSpriteView";
import { createLabUI, type LabState } from "./labPanel";

const PPM = 128;
const BEAM_X = 2.9;
const BEAM_Y = 2.35;

export function mountCharacterLab(host: HTMLElement, opts?: { onExit?: () => void }): () => void {
  const state: LabState = {
    pose: "idle",
    facing: 1,
    autoMove: false,
    slopeDeg: 0,
    rim: 0.25,
    ink: 0.85,
    lift: 3.25,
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
      spotMesh.visible = state.flashlight;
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

  const pivotTick = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.07, 0.05), new THREE.Vector3(0, 0.09, 0.05)]),
    new THREE.LineBasicMaterial({ color: "#7FB4E0", transparent: true, opacity: 0.7 }),
  );
  scene.add(pivotTick);

  // Kerucut senter diklip persis di garis tanah (hAbove >= 0) agar tidak menembus ke bawah tanah
  const beamUniforms = { uSlopeTan: { value: 0 } };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    vertexShader: `varying vec3 vW; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uSlopeTan; varying vec3 vW; varying vec2 vUv; void main(){
      float hAbove=vW.y-vW.x*uSlopeTan; if(hAbove<0.0) discard;
      float axial=smoothstep(0.0,0.92,vUv.y); float gFade=smoothstep(0.0,0.42,hAbove);
      gl_FragColor=vec4(0.50,0.72,0.90,(0.03+0.13*axial)*mix(0.62,1.0,gFade));
    }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(1.05, 6.4, 28, 1, true);
  coneGeo.translate(0, -3.2, 0);
  const beamGroup = new THREE.Group();
  beamGroup.position.set(BEAM_X, BEAM_Y, -0.4);
  beamGroup.add(
    new THREE.Mesh(coneGeo, beamMat),
    new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshBasicMaterial({ color: "#CBEAF8", transparent: true, opacity: 0.8 })),
  );
  scene.add(beamGroup);

  // Elips pendar lembut (uSpot) tepat di titik sorot kerucut menyentuh permukaan tanah
  const spotMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; void main(){
      vec2 p=vUv*2.0-1.0; float r=dot(p,p); if(r>1.0) discard;
      gl_FragColor=vec4(0.84,0.93,1.0,pow(1.0-r,1.85)*0.40);
    }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const spotMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.28), spotMat);
  scene.add(spotMesh);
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
    beamUniforms.uSlopeTan.value = slopeTan;

    const jumpCycle = (timeSec * 1.15) % 1;
    const jumpY = activePose === "jump" ? Math.max(0, 4 * jumpCycle * (1 - jumpCycle) * 0.92) : 0;
    const baseY = anyaX * slopeTan + jumpY;
    pivotTick.position.set(anyaX, anyaX * slopeTan, 0);

    const sweepAngle = -0.82 + Math.sin(timeSec * 0.95) * 0.34;
    beamGroup.rotation.z = sweepAngle;
    const dirX = Math.sin(sweepAngle), dirY = -Math.cos(sweepAngle);
    const tHit = (BEAM_X * slopeTan - BEAM_Y) / (dirY - dirX * slopeTan);
    const hitValid = state.flashlight && tHit > 0 && tHit < 12;
    const spotX = BEAM_X + tHit * dirX;
    spotMesh.visible = hitValid;
    if (hitValid) {
      spotMesh.position.set(spotX, spotX * slopeTan + 0.015, 0.03);
      spotMesh.rotation.z = slopeRad;
    }
    const spotGlow = hitValid ? Math.exp(-Math.pow((anyaX - spotX) / 0.85, 2)) : 0;
    const lightDirX = state.flashlight ? Math.cos(sweepAngle + Math.PI * 0.5) * 1.4 + 0.35 : 0.75;

    const actorPose: ActorPose = {
      x: anyaX, y: baseY, vx, facing: state.facing,
      pose: activePose === "crawl" ? "crawl" : activePose === "crouch" ? "crouch" : "stand",
      grounded: activePose !== "jump" || jumpY < 0.02,
      pushing: activePose === "push", climbing: activePose === "climb", frozen: false, groundSlope: slopeTan,
    };

    anyaView.setVisualParams(state.rim, state.ink, lightDirX, state.lift, spotGlow);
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
