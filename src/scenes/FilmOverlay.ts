// Film: grain halus + vignette lembut dalam SATU elemen DOM (id tetap, dipakai ulang saat replay).
// Tier low: vignette saja, tanpa blend dan tanpa animasi grain.
import { FILM_TUNE as T } from "../levels/fxTune";
import { lowTier, seeded } from "./FxKit";

export const FILM_ID = "anya-film";
const STYLE_ID = "anya-film-style";
let noiseUrl: string | null = null;
let noiseLowFlag: boolean | null = null;

function noise(low: boolean): string {
  if (noiseUrl && noiseLowFlag === low) return noiseUrl;
  const s = T.grainTilePx;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const img = g.createImageData(s, s);
  const r = seeded(77);
  const amp = T.grainAmp * (low ? T.grainLowScale : 1);
  const alpha = Math.round(T.grainAlpha * (low ? T.grainLowScale : 1) * 255);
  for (let i = 0; i < s * s; i++) {
    // Butir halus per-piksel dengan bias lembut ke arah gelap agar area gelap tidak berbintik kasar
    const raw = (r() - 0.5) * 2;
    const shaping = raw < 0 ? raw * 0.72 : raw * 0.88;
    const v = Math.max(0, Math.min(255, Math.round(128 + shaping * amp * 255)));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = alpha;
  }
  g.putImageData(img, 0, 0);
  noiseLowFlag = low;
  noiseUrl = c.toDataURL("image/png");
  return noiseUrl;
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const r = seeded(5), s = T.grainTilePx, n = T.grainSteps;
  let kf = "";
  for (let i = 0; i < n; i++) {
    const ox = Math.round(r() * s);
    const oy = Math.round(r() * s);
    kf += `${((i / n) * 100).toFixed(2)}%{background-position:center,${ox}px ${oy}px}`;
  }
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent =
    `@keyframes anya-grain{${kf}100%{background-position:center,0 0}}` +
    `#${FILM_ID}.grain{animation:anya-grain ${n / T.grainFps}s steps(1,end) infinite}` +
    `@media (prefers-reduced-motion:reduce){#${FILM_ID}.grain{animation:none}}`;
  document.head.appendChild(st);
}

export function ensureFilmOverlay(host: HTMLElement): HTMLElement {
  injectStyle();
  let el = document.getElementById(FILM_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = FILM_ID;
  }
  if (el.parentElement !== host) host.appendChild(el);
  const low = lowTier();
  const vg = `radial-gradient(ellipse at center, rgba(2,6,10,0) ${T.vignetteInner * 100}%, rgba(2,6,10,${T.vignetteStrength}) 100%)`;
  const st = el.style;
  st.position = "absolute";
  st.inset = "0";
  st.pointerEvents = "none";
  st.zIndex = "1";
  st.mixBlendMode = low ? "normal" : "soft-light";
  st.backgroundImage = low ? vg : `${vg}, url(${noise(low)})`;
  st.backgroundSize = low ? "100% 100%" : `100% 100%, ${T.grainTilePx}px ${T.grainTilePx}px`;
  st.backgroundRepeat = low ? "no-repeat" : "no-repeat, repeat";
  st.backgroundPosition = low ? "center" : "center, 0 0";
  el.classList.toggle("grain", !low);
  const legacy = document.getElementById("vignette");
  if (legacy) legacy.style.opacity = String(T.legacyVignetteK);
  return el;
}
