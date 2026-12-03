// Konstanta fisika & tampilan medan (terrain) — default mati; bisa diaktifkan via ?terrain=on|off di browser.
const TUNE = <T>(v: T): T => v;

function readUrlTerrainFlag(fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const q = new URLSearchParams(window.location.search).get("terrain");
    if (q === "on" || q === "1" || q === "true") return true;
    if (q === "off" || q === "0" || q === "false") return false;
  } catch {
    // abaikan jika location tidak tersedia
  }
  return fallback;
}

export const TERRAIN_TUNE = {
  enabled: readUrlTerrainFlag(TUNE(false)),
  maxHeightM: TUNE(0.95),
  maxSlopeDeg: TUNE(25),
  slideStartDeg: TUNE(15),
  slideEndDeg: TUNE(9),
  slideAccelK: TUNE(1.15),
  slideFriction: TUNE(1.4),
  steerK: TUNE(0.35),
  maxSlideSpeed: TUNE(7.5),
  snapDownM: TUNE(0.18),
  flatPaddingM: TUNE(1.6),
  segmentBlendM: TUNE(3.0),
  // Konstanta tampilan Prompt 6B
  meshStepM: TUNE(0.25),
  puddleMaxSlopeDeg: TUNE(4.0),
  blobTiltK: TUNE(1.0),
  camTerrainFollowK: TUNE(0.25),
  bodyTiltK: TUNE(0.5),
  mistFollowSmoothSec: TUNE(0.6),
};
