// Bootstrap prototipe: layar judul → Level 1 → kartu akhir. (Bukan bagian kontrak level.)
import level from "./levels/lv1_hujan_di_pagar.json";
import { AudioFX } from "./scenes/AudioFX";
import { InputControls } from "./scenes/InputControls";
import { Level1Scene } from "./scenes/Level1Scene";

const host = document.getElementById("game")!;
const fadeEl = document.getElementById("fade")!;
const litEl = document.getElementById("lit")!;
const title = document.getElementById("title")!;
const endCard = document.getElementById("end")!;

const input = new InputControls(host);
const audio = new AudioFX();
let scene!: Level1Scene;

function boot() {
  host.querySelector("canvas")?.remove();
  scene = new Level1Scene(host, structuredClone(level), input, audio, {
    setFade: (v) => (fadeEl.style.opacity = String(v)),
    setLit: (v) => (litEl.style.opacity = String(v * 0.9)),
    onEnd: () => endCard.classList.add("show"),
  });
  (window as unknown as { anya: Level1Scene }).anya = scene; // debug: anya.logic.warpTo(n)
}

boot();
scene.renderStill();

function begin() {
  if (!title.classList.contains("show")) return;
  title.classList.remove("show");
  audio.start();
  scene.start();
}
title.addEventListener("pointerdown", begin);
addEventListener("keydown", (e) => { if (e.key !== "Shift") begin(); });

document.getElementById("replay")!.addEventListener("click", () => {
  endCard.classList.remove("show");
  scene.dispose();
  boot();
  scene.start();
});
