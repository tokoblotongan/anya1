// Konstanta fisika & tampilan medan (terrain) — di browser default aktif (bisa dimatikan via ?terrain=off); di Node default mati.
const TUNE = <T>(v: T): T => v;

function readInitialTerrainFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(window.location.search).get("terrain");
    if (q === "off" || q === "0" || q === "false") return false;
    if (q === "on" || q === "1" || q === "true") return true;
  } catch {
    // abaikan jika location tidak tersedia
  }
  return TUNE(true);
}

export const TERRAIN_TUNE = {
  enabled: readInitialTerrainFlag(),
  maxHeightM: TUNE(0.95),
  maxSlopeDeg: TUNE(25),
  climbMaxDeg: TUNE(28),
  climbSpeedK: TUNE(0.35), // pengurangan kecepatan naik pada 25° (~35%)
  slideStartDeg: TUNE(15),
  slideEndDeg: TUNE(9),
  slideAccelK: TUNE(1.15),
  slideFriction: TUNE(1.4),
  steerK: TUNE(0.35),
  maxSlideSpeed: TUNE(7.5),
  snapDownM: TUNE(0.18),
  flatPaddingM: TUNE(1.6),
  segmentBlendM: TUNE(3.0),
  slidePose: {
    leanBackDeg: TUNE(24),
    legForwardDeg: TUNE(44),
    trailLegDeg: TUNE(14),
    armSpreadDeg: TUNE(34),
    balanceWaveAmp: TUNE(0.22),
    blendSec: TUNE(0.18),
  },
  // Konstanta tampilan Prompt 6B & 6C
  meshStepM: TUNE(0.25),
  puddleMaxSlopeDeg: TUNE(4.0),
  blobTiltK: TUNE(1.0),
  camTerrainFollowK: TUNE(0.45),
  bodyTiltK: TUNE(0.5),
  mistFollowSmoothSec: TUNE(0.6),
  propFollowK: TUNE(0.5),
  propSkirtDepthM: TUNE(1.2), // >= kedalaman lembah maksimum (~0,88 m) + 0,3 m
  bushFrontDensity: TUNE(0.15),
};
