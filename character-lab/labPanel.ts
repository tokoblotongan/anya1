// Panel UI & gaya mengambang untuk Character Lab Anya & Serigala (dirancang ringkas < 250 baris).
import type { ActiveFrameInfo, LabAnimName } from "../src/scenes/AnyaSpriteView";
import type { WolfAnimName } from "../src/scenes/WolfSpriteView";

export type LabState = {
  actor: "anya" | "wolf";
  pose: LabAnimName;
  wolfPose: WolfAnimName;
  facing: 1 | -1; autoMove: boolean; slopeDeg: number;
  rim: number; ink: number; lift: number;
  flashlight: boolean; showGround: boolean; showStand: boolean; showFence: boolean;
};

export type LabCallbacks = {
  onChange: () => void;
  onNudge: (dx: number, dy: number) => void;
  onResetNudge: () => void;
  onStepFrame: (delta: number) => void;
  onToggleFramePause: () => void;
  onCopyJson: () => Promise<boolean>;
  onExit?: () => void;
};

const POSES: readonly LabAnimName[] = ["idle", "walk", "run", "crouch", "crawl", "jump", "slide", "push", "climb"];
const WOLF_POSES: readonly WolfAnimName[] = ["wolf_patrol", "wolf_run", "wolf_fence_front", "wolf_fence_lunge", "wolf_roof_leap"];

const CSS = `
.anya-lab-root{position:fixed;inset:0;z-index:40;color:#CBEAF8;font:12px/1.35 system-ui,-apple-system,sans-serif;
background:linear-gradient(180deg,#040910 0%,#0E1F33 55%,#5E819D 145%)}
.anya-lab-stage{position:absolute;inset:0}.anya-lab-stage canvas{display:block;width:100%;height:100%}
.anya-lab-panel{position:fixed;top:10px;right:10px;z-index:42;width:278px;max-height:calc(100vh - 20px);overflow-y:auto;
background:rgba(4,9,16,.86);backdrop-filter:blur(8px);border:1px solid rgba(127,180,224,.34);
border-radius:10px;padding:10px 11px;box-shadow:0 12px 32px rgba(0,0,0,.5)}
.anya-lab-head{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px}
.anya-lab-title{font-weight:700;letter-spacing:.08em;font-size:11px;color:#CBEAF8}
.anya-lab-badge{font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(140,54,50,.35);border:1px solid rgba(140,54,50,.7);color:#F5C2BF}
.anya-lab-badge[data-ready="1"]{background:rgba(127,180,224,.2);border-color:#7FB4E0;color:#CBEAF8}
.anya-lab-poses{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;margin-bottom:8px}
.anya-lab-panel button{cursor:pointer;border:1px solid rgba(127,180,224,.3);border-radius:5px;
background:rgba(27,49,72,.45);color:#CBEAF8;padding:5px 6px;font:11px/1.2 system-ui,sans-serif}
.anya-lab-panel button:hover{border-color:#7FB4E0}
.anya-lab-panel button.active{background:#8C3632;border-color:#DF8882;color:#fff;font-weight:600}
.anya-lab-row2{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px}
.anya-lab-framebar{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:8px;font-size:11px;color:#B4D2EA}
.anya-lab-framebar .btns{display:flex;gap:3px}
.anya-lab-slider{margin-bottom:6px}
.anya-lab-slider label{display:flex;justify-content:space-between;font-size:11px;margin-bottom:1px;color:#B4D2EA}
.anya-lab-slider input{width:100%;accent-color:#7FB4E0;margin:0}
.anya-lab-sec{margin-top:7px;padding-top:7px;border-top:1px solid rgba(127,180,224,.18)}
.anya-lab-chk{display:flex;align-items:center;gap:6px;cursor:pointer;font-size:11px;color:#C9E2F5;margin-bottom:3px}
.anya-lab-chk input{accent-color:#7FB4E0;margin:0}
.anya-lab-metric{font-size:10px;padding:4px 6px;border-radius:4px;background:rgba(14,31,51,.7);color:#B4D2EA;margin-top:4px}
.anya-lab-metric.warn{color:#F6B8B3;border:1px solid rgba(224,108,101,.45)}
.anya-lab-nudge{display:grid;grid-template-columns:auto repeat(2,1fr);gap:4px;align-items:center;font-size:11px;margin-top:4px}
.anya-lab-nudge .pair{display:flex;gap:3px}
.anya-lab-nudge .pair button{flex:1;padding:3px 5px}
.anya-lab-meta{margin-top:6px;font-size:10px;color:rgba(203,234,248,.62);display:flex;justify-content:space-between;align-items:center}
`;

export function createLabUI(host: HTMLElement, state: LabState, cb: LabCallbacks) {
  if (!document.getElementById("anya-lab-css")) {
    const st = document.createElement("style");
    st.id = "anya-lab-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement("div");
  root.className = "anya-lab-root";
  const stage = document.createElement("div");
  stage.className = "anya-lab-stage";
  root.appendChild(stage);

  const panel = document.createElement("aside");
  panel.className = "anya-lab-panel";
  panel.innerHTML = `
    <div class="anya-lab-head">
      ${cb.onExit ? `<button data-el="exit" style="font-size:10px;padding:3px 7px">← Kembali ke Game</button>` : `<span class="anya-lab-title">SPRITE LAB</span>`}
      <span class="anya-lab-badge" data-el="badge" data-ready="0">memuat...</span>
    </div>
    <button data-el="actorToggle" style="width:100%;margin-bottom:6px;font-weight:600">Aktor: Anya / Serigala</button>
    <div class="anya-lab-poses" data-el="poseGrid"></div>
    <div class="anya-lab-row2">
      <button data-el="flip">Arah: Kanan (→)</button>
      <button data-el="autoMove">Auto-Gerak: OFF</button>
    </div>
    <div class="anya-lab-framebar">
      <span data-el="frameLabel">Frame 1/1</span>
      <div class="btns">
        <button data-el="prevF">|◀</button><button data-el="pauseF">⏸</button><button data-el="nextF">▶|</button>
      </div>
    </div>
    <div class="anya-lab-slider"><label><span>uRim (#5E88B5)</span><span data-val="rim">0.25</span></label>
      <input data-in="rim" type="range" min="0" max="2" step="0.05" value="0.25" /></div>
    <div class="anya-lab-slider"><label><span>Ketebalan uInk</span><span data-val="ink">0.85</span></label>
      <input data-in="ink" type="range" min="0" max="3" step="0.05" value="0.85" /></div>
    <div class="anya-lab-slider"><label><span>Shadow Lift</span><span data-val="lift">3.25</span></label>
      <input data-in="lift" type="range" min="1" max="6" step="0.05" value="3.25" /></div>
    <div class="anya-lab-slider"><label><span>Lereng / Lean</span><span data-val="slope">0°</span></label>
      <input data-in="slope" type="range" min="-25" max="25" step="1" value="0" /></div>
    <div class="anya-lab-sec">
      <label class="anya-lab-chk"><input data-chk="flash" type="checkbox" checked /> Sorotan senter penjaga</label>
      <label class="anya-lab-chk"><input data-chk="ground" type="checkbox" checked /> Garis tanah (y = 0)</label>
      <label class="anya-lab-chk"><input data-chk="stand" type="checkbox" checked /> Garis tinggi berdiri (1.36 m)</label>
      <label class="anya-lab-chk"><input data-chk="fence" type="checkbox" checked /> Batas bawah pagar (0.62 m)</label>
      <div class="anya-lab-metric" data-el="metric">Tinggi frame: -</div>
    </div>
    <div class="anya-lab-sec">
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#B4D2EA">
        <span>Live Nudge Pivot (ox / oy)</span><span data-el="pivotVal">0, 0</span>
      </div>
      <div class="anya-lab-nudge">
        <span>Offset X:</span><div class="pair"><button data-nx="-1">← -1px</button><button data-nx="1">+1px →</button></div>
        <button data-el="resetNudge" style="padding:3px 6px">Reset</button>
        <span>Offset Y:</span><div class="pair"><button data-ny="-1">↓ -1px</button><button data-ny="1">+1px ↑</button></div>
        <button data-el="copyJson" style="padding:3px 6px">Salin</button>
      </div>
    </div>
    <div class="anya-lab-meta"><span>128 ppm (2.5D Ortho)</span><span data-el="strideVal">stride: -</span></div>
  `;
  root.appendChild(panel);
  host.appendChild(root);

  const q = <T extends HTMLElement>(s: string) => panel.querySelector(s) as T;
  const poseGrid = q<HTMLDivElement>('[data-el="poseGrid"]');
  const actorBtn = q<HTMLButtonElement>('[data-el="actorToggle"]');
  const flipBtn = q<HTMLButtonElement>('[data-el="flip"]');
  const autoBtn = q<HTMLButtonElement>('[data-el="autoMove"]');
  const pauseBtn = q<HTMLButtonElement>('[data-el="pauseF"]');
  const badge = q<HTMLSpanElement>('[data-el="badge"]');
  const frameLabel = q<HTMLSpanElement>('[data-el="frameLabel"]');
  const metricEl = q<HTMLDivElement>('[data-el="metric"]');
  const pivotVal = q<HTMLSpanElement>('[data-el="pivotVal"]');
  const strideVal = q<HTMLSpanElement>('[data-el="strideVal"]');
  const copyBtn = q<HTMLButtonElement>('[data-el="copyJson"]');

  const renderPoses = () => {
    const list = state.actor === "wolf" ? WOLF_POSES : POSES;
    poseGrid.innerHTML = list.map((p) => `<button data-pose="${p}">${state.actor === "wolf" ? p : `anya_${p}`}</button>`).join("");
    poseGrid.querySelectorAll<HTMLButtonElement>("[data-pose]").forEach((b) => b.addEventListener("click", () => {
      if (state.actor === "wolf") state.wolfPose = b.dataset.pose as WolfAnimName;
      else state.pose = b.dataset.pose as LabAnimName;
      syncControls();
      cb.onChange();
    }));
  };

  const syncControls = () => {
    const cur = state.actor === "wolf" ? state.wolfPose : state.pose;
    actorBtn.textContent = state.actor === "wolf" ? "Aktor: Serigala (Klik → Anya)" : "Aktor: Anya (Klik → Serigala)";
    poseGrid.querySelectorAll<HTMLButtonElement>("[data-pose]").forEach((b) => b.classList.toggle("active", b.dataset.pose === cur));
    flipBtn.textContent = state.facing > 0 ? "Arah: Kanan (→)" : "Arah: Kiri (←)";
    autoBtn.textContent = state.autoMove ? "Auto-Gerak: ON" : "Auto-Gerak: OFF";
    autoBtn.classList.toggle("active", state.autoMove);
  };

  renderPoses();
  actorBtn.addEventListener("click", () => {
    state.actor = state.actor === "anya" ? "wolf" : "anya";
    renderPoses(); syncControls(); cb.onChange();
  });
  if (cb.onExit) q('[data-el="exit"]').addEventListener("click", cb.onExit);
  flipBtn.addEventListener("click", () => { state.facing = state.facing > 0 ? -1 : 1; syncControls(); cb.onChange(); });
  autoBtn.addEventListener("click", () => { state.autoMove = !state.autoMove; syncControls(); cb.onChange(); });
  q('[data-el="prevF"]').addEventListener("click", () => cb.onStepFrame(-1));
  q('[data-el="nextF"]').addEventListener("click", () => cb.onStepFrame(1));
  pauseBtn.addEventListener("click", () => cb.onToggleFramePause());

  const bindSlider = (k: "rim" | "ink" | "lift" | "slope", fmt: (n: number) => string) => {
    const inp = q<HTMLInputElement>(`[data-in="${k}"]`);
    const out = q<HTMLSpanElement>(`[data-val="${k}"]`);
    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      if (k === "rim") state.rim = v;
      else if (k === "ink") state.ink = v;
      else if (k === "lift") state.lift = v;
      else state.slopeDeg = v;
      out.textContent = fmt(v);
      cb.onChange();
    });
  };
  bindSlider("rim", (v) => v.toFixed(2));
  bindSlider("ink", (v) => v.toFixed(2));
  bindSlider("lift", (v) => v.toFixed(2));
  bindSlider("slope", (v) => `${v}°`);

  const bindChk = (k: "flash" | "ground" | "stand" | "fence", set: (v: boolean) => void) => {
    q<HTMLInputElement>(`[data-chk="${k}"]`).addEventListener("change", (e) => {
      set((e.target as HTMLInputElement).checked);
      cb.onChange();
    });
  };
  bindChk("flash", (v) => (state.flashlight = v));
  bindChk("ground", (v) => (state.showGround = v));
  bindChk("stand", (v) => (state.showStand = v));
  bindChk("fence", (v) => (state.showFence = v));

  panel.querySelectorAll<HTMLButtonElement>("[data-nx]").forEach((b) =>
    b.addEventListener("click", () => cb.onNudge(Number(b.dataset.nx), 0)));
  panel.querySelectorAll<HTMLButtonElement>("[data-ny]").forEach((b) =>
    b.addEventListener("click", () => cb.onNudge(0, Number(b.dataset.ny))));
  q('[data-el="resetNudge"]').addEventListener("click", () => cb.onResetNudge());
  copyBtn.addEventListener("click", async () => {
    const ok = await cb.onCopyJson();
    copyBtn.textContent = ok ? "Tersalin!" : "Gagal";
    setTimeout(() => (copyBtn.textContent = "Salin"), 1400);
  });

  syncControls();
  return {
    stage,
    setTextureStatus(ready: boolean) {
      badge.textContent = ready ? `atlas: ${state.actor === "wolf" ? "wolf.webp" : "anya.webp"}` : "fallback: #8C3632";
      badge.dataset.ready = ready ? "1" : "0";
    },
    updateInfo(info: ActiveFrameInfo) {
      syncControls();
      pauseBtn.textContent = info.paused ? "▶" : "⏸";
      frameLabel.textContent = `${info.animKey} [${info.frameIdx + 1}/${info.frameCount}]`;
      pivotVal.textContent = `ox:${info.ox} oy:${info.oy} (Δ${info.dx >= 0 ? "+" : ""}${info.dx},${info.dy >= 0 ? "+" : ""}${info.dy})`;
      strideVal.textContent = info.stride ? `stride: ${info.stride.toFixed(2)} m` : "stride: -";
      const overFence = state.actor === "anya" && state.pose === "crawl" && info.heightM > 0.62;
      metricEl.className = `anya-lab-metric${overFence ? " warn" : ""}`;
      metricEl.textContent = overFence
        ? `Ukuran: ${info.fw}×${info.fh}px (${info.heightM.toFixed(2)} m > batas 0.62 m!)`
        : `Ukuran: ${info.fw}×${info.fh}px · tinggi ${info.heightM.toFixed(2)} m`;
    },
    destroy() { root.remove(); },
  };
}
