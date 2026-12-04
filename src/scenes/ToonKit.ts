// Material cel-shading + rim light biru, dan tekstur kanvas prosedural (tanpa file aset).
import * as THREE from "three";
import { FENCE_PATROL_TUNE, LIGHT_TUNE } from "../levels/levelConfig";

let gradient: THREE.DataTexture | null = null;

/** Gradien 4 tingkat untuk MeshToonMaterial (bayangan bertahap, lebih mirip lukisan). */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const steps = LIGHT_TUNE.toonSteps;
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  gradient = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map<string, THREE.Material>();

const FOG_PATCH = `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor * uFogK );
  #endif
`;

/**
 * Toon + rim fresnel. rim=0: tanpa rim (properti latar).
 * fogK < 1 mengurangi pengaruh kabut pada material ini (dipakai aktor agar lebih terbaca).
 */
export function toon(hex: string, rim = 0.0, rimHex = "#7FB4E0", emissive = "#000000", fogK = 1): THREE.MeshToonMaterial {
  const key = `${hex}|${rim}|${rimHex}|${emissive}|${fogK}`;
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshToonMaterial;
  const m = new THREE.MeshToonMaterial({ color: hex, gradientMap: toonGradient(), emissive });
  if (rim > 0 || fogK < 1) {
    const rimColor = new THREE.Color(rimHex);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = { value: rimColor };
      sh.uniforms.uRimK = { value: rim };
      sh.uniforms.uFogK = { value: fogK };
      sh.fragmentShader = "uniform vec3 uRim; uniform float uRimK; uniform float uFogK;\n" + sh.fragmentShader;
      if (rim > 0) {
        const inject = `
          float rimF = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
          outgoingLight += uRim * pow(rimF, 2.6) * uRimK;
        `;
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <opaque_fragment>", inject + "\n#include <opaque_fragment>")
          .replace("#include <output_fragment>", inject + "\n#include <output_fragment>");
      }
      if (fogK < 1) sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", FOG_PATCH);
    };
    m.customProgramCacheKey = () => key;
  }
  cache.set(key, m);
  return m;
}

/** Siluet murni (tidak terpengaruh kabut/cahaya) untuk lapisan depan. */
export function silhouette(hex: string): THREE.MeshBasicMaterial {
  const key = `sil|${hex}`;
  const hit = cache.get(key);
  if (hit) return hit as THREE.MeshBasicMaterial;
  const m = new THREE.MeshBasicMaterial({ color: hex, fog: false });
  cache.set(key, m);
  return m;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** Kawat jaring (chain-link) tebal & kontras agar terbaca jelas dari kamera. */
export function chainLinkTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  g.lineCap = "round";
  // bayangan gelap tipis di sisi kawat untuk kontras siluet
  g.strokeStyle = "rgba(8,14,20,0.9)";
  g.lineWidth = FENCE_PATROL_TUNE.wireThicknessPx + 1.6;
  g.beginPath();
  g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath();
  g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64);
  g.stroke();
  // kawat logam terang
  g.strokeStyle = "rgba(182,208,228,0.96)";
  g.lineWidth = FENCE_PATROL_TUNE.wireThicknessPx;
  g.beginPath();
  g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath();
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ikon peringatan karantina / anjing penjaga di pagar (tanpa teks). */
export function warningSignTexture(accentHex = "#B82925"): THREE.CanvasTexture {
  const [c, g] = canvas(96, 112);
  g.fillStyle = "#16222E";
  g.fillRect(0, 0, 96, 112);
  g.strokeStyle = "#8BA6BC";
  g.lineWidth = 4;
  g.strokeRect(4, 4, 88, 104);
  // segitiga bahaya redup
  g.strokeStyle = accentHex;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(48, 14); g.lineTo(82, 72); g.lineTo(14, 72); g.closePath();
  g.stroke();
  // siluet kepala anjing galak / tengkorak sederhana di tengah segitiga
  g.fillStyle = "#CBEAF8";
  g.beginPath(); g.arc(48, 49, 10, 0, Math.PI * 2); g.fill();
  g.fillRect(41, 55, 14, 10);
  g.fillStyle = "#16222E";
  g.fillRect(43, 46, 3, 4); g.fillRect(50, 46, 3, 4);
  // garis strip bahaya di bawah
  g.fillStyle = accentHex;
  for (let x = 12; x < 80; x += 18) g.fillRect(x, 84, 10, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Selebaran basah bergambar siluet anjing (tanpa tulisan). */
export function posterTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 160);
  g.fillStyle = "#E8F4FA";
  g.fillRect(0, 0, 128, 160);
  g.fillStyle = "rgba(94,129,157,0.22)";
  for (let i = 0; i < 7; i++) g.fillRect(10 + i * 16, 0, 3, 160);
  g.fillStyle = "#182430";
  g.beginPath(); g.ellipse(62, 82, 30, 15, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(94, 62, 13, 12, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(100, 60, 18, 9);
  g.beginPath(); g.moveTo(86, 54); g.lineTo(90, 40); g.lineTo(96, 52); g.fill();
  g.beginPath(); g.moveTo(34, 76); g.lineTo(26, 50); g.lineTo(38, 72); g.fill();
  for (const lx of [40, 52, 74, 86]) g.fillRect(lx, 90, 6, 26);
  g.fillRect(14, 128, 100, 5); g.fillRect(14, 139, 70, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bercak radial lembut (genangan cahaya sorot di tanah, lampu, glow). */
export function radialTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)"): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.45, inner.replace(/[\d.]+\)$/, "0.45)"));
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Tanah lumpur basah dengan gradien dari bidang main (#0E1A26) ke depan kamera (#040910) + kilau basah lemah. */
export function groundTexture(baseHex: string, frontHex = "#040910", glossK = 0.14): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.68, baseHex);
  grad.addColorStop(1, frontHex);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const a = Math.random() * 0.12;
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(120,160,190,${a * 0.5})`;
    g.fillRect(x, y, 1 + Math.random() * 4, 1 + Math.random() * 2);
  }
  const sheen = g.createLinearGradient(0, 16, 0, 220);
  sheen.addColorStop(0, `rgba(127,180,224,${glossK * 0.35})`);
  sheen.addColorStop(0.55, `rgba(94,129,157,${glossK * 0.55})`);
  sheen.addColorStop(1, "rgba(4,9,16,0)");
  g.fillStyle = sheen;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Kerucut cahaya volumetrik palsu (additive, fade di tepi & ujung). */
export function lightConeMaterial(hex: string, strength = 0.55): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(hex) }, uK: { value: strength } },
    vertexShader: `
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        vT = -position.y;
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uK;
      varying float vT; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float along = mix(1.0, 0.35, vT) * smoothstep(0.0, 0.06, vT);
        gl_FragColor = vec4(uColor * edge * along * uK, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
}

/** Kerucut terbuka dengan apex di origin, mengarah ke -Y sepanjang 1 m (skala Y = panjang). */
export function coneGeometry(radius: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(radius, 1, 28, 1, true);
  g.translate(0, -0.5, 0);
  return g;
}

/** Sinar kabut: memudar halus di kiri-kanan (gradasi horizontal) dan atas-bawah, tanpa tepi kotak. */
export function softRayTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  const h = g.createLinearGradient(0, 0, 256, 0);
  h.addColorStop(0, "rgba(160,210,240,0)");
  h.addColorStop(0.5, "rgba(160,210,240,0.16)");
  h.addColorStop(1, "rgba(160,210,240,0)");
  g.fillStyle = h;
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = "destination-in";
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, "rgba(255,255,255,0.9)");
  v.addColorStop(0.5, "rgba(255,255,255,0.6)");
  v.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
