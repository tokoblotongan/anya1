// Film: grain halus + vignette lembut dalam SATU elemen DOM (id tetap, dipakai ulang saat replay).
// Tier low: vignette saja, tanpa blend dan tanpa animasi grain.
import { FILM_TUNE as T } from "../levels/fxTune";
import { lowTier, seeded } from "./FxKit";

export const FILM_ID = "anya-film";
const STYLE_ID = "anya-film-style";
let noiseUrl: string | null = null;

function noise(): string {
  if (noiseUrl) return noiseUrl;
  const s = T.grainTilePx;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const img = g.createImageData(s, s);
  const r = seeded(77);
  for (let i = 0; i < s * s; i++) {
    const v = Math.max(0, Math.min(255, 128 + (r() - 0.5) * 2 * T.grainAmp * 255)); // abu netral 128 untuk overlay
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = Math.round(T.grainAlpha * 255);
  }
  g.putImageData(img, 0, 0);
  return (noiseUrl = c.toDataURL("image/png"));
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const r = seeded(5), s = T.grainTilePx, n = T.grainSteps;
  let kf = "";
  for (let i = 0; i < n; i++) {
    kf += `${((i / n) * 100).toFixed(2)}%{background-position:center,${Math.round(r() * s)}px ${Math.round(r() * s)}px}`;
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
  st.mixBlendMode = low ? "normal" : "overlay";
  st.backgroundImage = low ? vg : `${vg}, url(${noise()})`;
  st.backgroundSize = low ? "100% 100%" : `100% 100%, ${T.grainTilePx}px ${T.grainTilePx}px`;
  st.backgroundRepeat = low ? "no-repeat" : "no-repeat, repeat";
  st.backgroundPosition = low ? "center" : "center, 0 0";
  el.classList.toggle("grain", !low);
  // vignette lama di index.html diredam agar tidak menumpuk dengan yang baru
  const legacy = document.getElementById("vignette");
  if (legacy) legacy.style.opacity = String(T.legacyVignetteK);
  return el;
}
