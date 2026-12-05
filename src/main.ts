// Bootstrap prototipe: layar judul → Level 1 → kartu akhir, plus sakelar Character Lab (?lab=1 atau tombol mengambang).
import level from "./levels/lv1_hujan_di_pagar.json";
import { AudioFX } from "./scenes/AudioFX";
import { InputControls } from "./scenes/InputControls";
import { Level1Scene } from "./scenes/Level1Scene";

const host = document.getElementById("game")!;
const fadeEl = document.getElementById("fade")!;
const litEl = document.getElementById("lit")!;
const vigEl = document.getElementById("vignette")!;
const title = document.getElementById("title")!;
const endCard = document.getElementById("end")!;

const input = new InputControls(host);
const audio = new AudioFX();
let scene: Level1Scene | null = null;
let labUnmount: (() => void) | null = null;
let labActive = false;
let wasPlaying = false;

const params = new URLSearchParams(location.search);
const isDevPreview =
  import.meta.env.DEV ||
  params.has("lab") ||
  /localhost|127\.0\.0\.1|ais-|run\.app/i.test(location.hostname);

const labBtn = document.createElement("button");
labBtn.textContent = "[Lab Karakter]";
labBtn.style.cssText = [
  "position:fixed", "top:14px", "right:14px", "z-index:35", "cursor:pointer",
  "padding:6px 11px", "border-radius:6px", "font:600 12px/1.2 system-ui,sans-serif",
  "background:rgba(4,9,16,.82)", "color:#CBEAF8", "border:1px solid rgba(127,180,224,.45)",
  "backdrop-filter:blur(6px)",
].join(";");
if (isDevPreview) document.body.appendChild(labBtn);

function setGameChrome(visible: boolean) {
  const disp = visible ? "" : "none";
  vigEl.style.display = disp;
  litEl.style.display = disp;
  fadeEl.style.display = disp;
  title.style.display = disp;
  endCard.style.display = disp;
  labBtn.style.display = visible && isDevPreview ? "" : "none";
}

function boot(): Level1Scene {
  host.querySelector("canvas")?.remove();
  const s = new Level1Scene(host, structuredClone(level), input, audio, {
    setFade: (v) => (fadeEl.style.opacity = String(v)),
    setLit: (v) => (litEl.style.opacity = String(v * 0.9)),
    onEnd: () => endCard.classList.add("show"),
  });
  scene = s;
  (window as unknown as { anya: Level1Scene | null }).anya = s; // debug: anya.logic.warpTo(n)
  return s;
}

async function enterLab() {
  if (labActive) return;
  labActive = true;
  wasPlaying = !title.classList.contains("show") && !endCard.classList.contains("show");
  title.classList.remove("show");
  endCard.classList.remove("show");
  audio.setPaused(true);
  scene?.dispose();
  scene = null;
  setGameChrome(false);
  const { mountCharacterLab } = await import("../character-lab/labMain");
  if (!labActive) return;
  labUnmount = mountCharacterLab(host, { onExit: exitLab });
}

function exitLab() {
  if (!labActive) return;
  labActive = false;
  labUnmount?.();
  labUnmount = null;
  if (new URLSearchParams(location.search).has("lab")) {
    const u = new URL(location.href);
    u.searchParams.delete("lab");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }
  setGameChrome(true);
  const s = boot();
  if (wasPlaying) {
    audio.setPaused(false);
    audio.start();
    s.start();
  } else {
    title.classList.add("show");
    s.renderStill();
  }
}

labBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
labBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  void enterLab();
});

if (params.get("lab") === "1") {
  void enterLab();
} else {
  boot().renderStill();
}

function begin() {
  if (labActive || !title.classList.contains("show")) return;
  title.classList.remove("show");
  audio.setPaused(false);
  audio.start();
  scene?.start();
}
title.addEventListener("pointerdown", begin);
addEventListener("keydown", (e) => { if (e.key !== "Shift") begin(); });

document.getElementById("replay")!.addEventListener("click", () => {
  if (labActive) return;
  endCard.classList.remove("show");
  scene?.dispose();
  boot();
  scene?.start();
});
