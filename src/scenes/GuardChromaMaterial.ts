// Material shader 2.5D penjaga (gaya The Last Lantern + palet malam ANYA): rim #7FB4E0, pendar lensa senter, kabut malam.
import * as THREE from "three";
import { SENTRY_SPRITE_TUNE as ST } from "../levels/guardTune";
import { XFILES_PALETTE as PAL } from "../levels/levelConfig";

const VERT = `
varying vec2 vUv;
varying float vViewDist;
void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewDist = length(mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}`;

const FRAG = `
uniform sampler2D uMap;
uniform vec2 uTexSize;
uniform vec4 uUvRect;
uniform float uFlipX;
uniform vec3 uRim;
uniform float uRimStrength;
uniform float uNightShade;
uniform float uTorchGlow;
uniform vec2 uLightDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogK;
uniform float uAlphaTest;
varying vec2 vUv;
varying float vViewDist;

void main() {
  float localU = uFlipX > 0.5 ? (1.0 - vUv.x) : vUv.x;
  vec2 uv = uUvRect.xy + vec2(localU, vUv.y) * uUvRect.zw;
  vec4 tex = texture2D(uMap, uv);
  if (tex.a < uAlphaTest) discard;

  // Rim light tipis #7FB4E0 pada tepi siluet yang menghadap arah cahaya bulan/sorot
  float rim = 0.0;
  if (uRimStrength > 0.001) {
    float dirX = uFlipX > 0.5 ? -uLightDir.x : uLightDir.x;
    vec2 stepUv = (1.35 / max(uTexSize, vec2(1.0))) * normalize(vec2(dirX, uLightDir.y));
    float nA = texture2D(uMap, uv + stepUv).a;
    rim = smoothstep(0.35, 0.92, 1.0 - nA) * smoothstep(0.45, 0.9, tex.a) * uRimStrength;
  }

  // Sedikit redup malam agar tidak tampak seperti stiker terang + pendar lensa senter redup
  vec3 col = tex.rgb * uNightShade;
  float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  float lensMask = smoothstep(0.62, 0.92, luma) * smoothstep(0.25, 0.65, localU) * (1.0 - smoothstep(0.55, 0.85, vUv.y));
  col += vec3(0.55, 0.78, 0.95) * lensMask * uTorchGlow;
  col = mix(col, uRim, clamp(rim, 0.0, 0.72));

  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
  col = mix(col, uFogColor, clamp(fogF * uFogK, 0.0, 1.0));

  gl_FragColor = vec4(col, tex.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type GuardChromaMaterial = THREE.ShaderMaterial & {
  userData: {
    setFrame(x: number, y: number, w: number, h: number, sheetW: number, sheetH: number, flipX: boolean): void;
    setEnv(fogColor?: THREE.Color, fogDensity?: number, fogK?: number, lx?: number, ly?: number, alert?: number): void;
  };
};

export function createGuardPlaneGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0); // titik tumpu tepat di telapak kaki (y = 0)
  return geo;
}

export function createGuardChromaMaterial(rimHex: string = PAL.rimLightBlueHex, fogK = ST.fogK): GuardChromaMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: null },
      uTexSize: { value: new THREE.Vector2(1024, 1024) },
      uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uFlipX: { value: 0 },
      uRim: { value: new THREE.Color(rimHex) },
      uRimStrength: { value: ST.rimStrength },
      uNightShade: { value: ST.nightShade },
      uTorchGlow: { value: ST.torchGlow },
      uLightDir: { value: new THREE.Vector2(-0.45, 0.89) },
      uFogColor: { value: new THREE.Color(PAL.bgFogTopHex) },
      uFogDensity: { value: 0 },
      uFogK: { value: fogK },
      uAlphaTest: { value: ST.alphaTest },
    },
  }) as GuardChromaMaterial;

  mat.userData.setFrame = (x, y, w, h, sheetW, sheetH, flipX) => {
    const padX = Math.min(0.45, w * 0.02);
    const padY = Math.min(0.45, h * 0.02);
    const u0 = (x + padX) / sheetW;
    const u1 = (x + w - padX) / sheetW;
    const v0 = 1 - (y + h - padY) / sheetH;
    const v1 = 1 - (y + padY) / sheetH;
    (mat.uniforms.uUvRect.value as THREE.Vector4).set(u0, v0, u1 - u0, v1 - v0);
    mat.uniforms.uFlipX.value = flipX ? 1 : 0;
  };

  mat.userData.setEnv = (fogColor, fogDensity = 0, nextFogK = fogK, lx = -0.45, ly = 0.89, alert = 0) => {
    if (fogColor) (mat.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
    mat.uniforms.uFogDensity.value = fogDensity;
    mat.uniforms.uFogK.value = nextFogK;
    (mat.uniforms.uLightDir.value as THREE.Vector2).set(lx, ly);
    mat.uniforms.uTorchGlow.value = ST.torchGlow * (1 + alert * 0.85);
  };

  return mat;
}
