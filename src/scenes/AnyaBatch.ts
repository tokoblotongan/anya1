// WebGL2 RawShaderMaterial SpriteBatch (adaptasi The Last Lantern) untuk sprite 2.5D Perspektif.
import * as THREE from "three";

const MAX_QUADS = 24;

export type SpriteDraw = {
  cx: number; groundY: number; w: number; h: number;
  u0?: number; v0?: number; u1?: number; v1?: number;
  flipX?: boolean; theta?: number; leanRad?: number; slopeRad?: number;
  rightX?: number; rightZ?: number;
  z?: number; ink?: number; tint?: string; alpha?: number;
};

const VERT = `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
in vec2 uv;
in float aInk;
in float aShadow;
in vec4 aTint;
out vec2 vUv;
out float vInk;
out float vShadow;
out vec4 vTint;
out float vViewDist;
void main() {
  vUv = uv;
  vInk = aInk;
  vShadow = aShadow;
  vTint = aTint;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewDist = length(mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}`;

const FRAG = `
precision highp float;
uniform sampler2D uMap;
uniform float uHasMap;
uniform vec2 uTexSize;
uniform vec3 uRim;
uniform float uRimStrength;
uniform float uInkWidth;
uniform float uShadowLift;
uniform float uFlashHit;
uniform vec2 uLightDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogK;
uniform float uAlphaTest;
uniform float uEyeGlow;
in vec2 vUv;
in float vInk;
in float vShadow;
in vec4 vTint;
in float vViewDist;
out vec4 fragColor;

float sampleBox(vec2 uv) {
  return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
}

void main() {
  if (vShadow > 0.5) {
    vec2 p = vUv * 2.0 - 1.0;
    float r = dot(p, p);
    if (r > 1.0) discard;
    float edge = pow(1.0 - r, 1.45);
    float lifted = clamp(edge * vTint.a * (1.0 / max(1.0, uShadowLift * 0.42)), 0.0, 0.72);
    fragColor = vec4(vTint.rgb * lifted, lifted);
    return;
  }

  vec2 dUv = max(abs(dFdx(vUv)), abs(dFdy(vUv)));
  vec4 base = uHasMap > 0.5 ? texture(uMap, vUv) * vTint : vTint;
  float alpha = uHasMap > 0.5 ? base.a : sampleBox(vUv) * vTint.a;

  // Outline ink dinamis berbasis turunan layar dFdx/dFdy agar tajam di segala zoom perspektif
  float ink = 0.0;
  if (vInk > 0.01 && uInkWidth > 0.01) {
    vec2 stepUv = uHasMap > 0.5
      ? max(dUv * uInkWidth * 1.35, uInkWidth / max(uTexSize, vec2(1.0)))
      : dUv * max(1.5, uInkWidth * 2.2);
    if (uHasMap > 0.5) {
      float nA = max(
        max(texture(uMap, vUv + vec2(stepUv.x, 0.0)).a, texture(uMap, vUv - vec2(stepUv.x, 0.0)).a),
        max(texture(uMap, vUv + vec2(0.0, stepUv.y)).a, texture(uMap, vUv - vec2(0.0, stepUv.y)).a)
      );
      ink = clamp((nA - alpha) * vInk, 0.0, 1.0);
    } else {
      float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
      float pxThick = max(stepUv.x, stepUv.y);
      ink = (1.0 - smoothstep(pxThick * 0.7, pxThick * 1.35, edgeDist)) * alpha * vInk;
    }
  }
  float outAlpha = max(alpha, ink * 0.95);
  if (outAlpha < uAlphaTest) discard;

  // Rim tipis ~1.2 px hanya pada tepi luar siluet yang menghadap arah bulan/cahaya
  float rim = 0.0;
  if (alpha > 0.1 && uRimStrength > 0.001) {
    float uvSignX = dFdx(vUv.x) >= 0.0 ? 1.0 : -1.0;
    vec2 dir = normalize(vec2(uLightDir.x * uvSignX, uLightDir.y));
    if (uHasMap > 0.5) {
      vec2 off = (1.2 / max(uTexSize, vec2(1.0))) * dir;
      rim = smoothstep(0.4, 0.95, 1.0 - texture(uMap, vUv + off).a) * step(0.8, alpha) * uRimStrength;
    } else {
      float sx = uLightDir.x > 0.0 ? (1.0 - vUv.x) : vUv.x;
      float sy = uLightDir.y > 0.0 ? (1.0 - vUv.y) : vUv.y;
      rim = (1.0 - smoothstep(0.02, 0.10, min(sx, sy))) * uRimStrength * 0.85;
    }
  }

  vec3 rawRgb = uHasMap > 0.5 && alpha > 0.004 ? base.rgb / alpha : base.rgb;
  float eyeMask = step(0.45, alpha) * step(0.42, rawRgb.r) * step(rawRgb.g * 1.85, rawRgb.r) * step(rawRgb.b * 1.85, rawRgb.r);
  vec3 liftedCol = pow(max(rawRgb, vec3(0.0001)), vec3(1.0 / (1.0 + uShadowLift * 0.06)));
  vec3 spotTint = liftedCol * vec3(1.14, 1.08, 0.96) + vec3(0.075, 0.055, 0.032);
  vec3 litCol = mix(liftedCol, spotTint, clamp(uFlashHit * step(0.35, alpha), 0.0, 0.65));
  litCol += rawRgb * vec3(0.7, 0.14, 0.08) * eyeMask * uEyeGlow;
  vec3 col = mix(litCol, uRim, clamp(rim, 0.0, 0.72));
  col = mix(col, vec3(0.015, 0.035, 0.062), ink * 0.92);
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
  col = mix(col, uFogColor, clamp(fogF * uFogK * (1.0 - eyeMask * uEyeGlow * 0.85), 0.0, 1.0));
  fragColor = vec4(col * outAlpha, outAlpha);
}`;

export class AnyaBatch {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.RawShaderMaterial;
  private maxQuads: number;
  private geo: THREE.BufferGeometry;
  private dummyTex: THREE.DataTexture;
  private pos: Float32Array;
  private uv: Float32Array;
  private ink: Float32Array;
  private shd: Float32Array;
  private tint: Float32Array;
  private count = 0;
  private tmpCol = new THREE.Color();

  constructor(rimHex = "#5E88B5", maxQuads = MAX_QUADS) {
    this.maxQuads = Math.max(1, maxQuads);
    this.pos = new Float32Array(this.maxQuads * 4 * 3);
    this.uv = new Float32Array(this.maxQuads * 4 * 2);
    this.ink = new Float32Array(this.maxQuads * 4);
    this.shd = new Float32Array(this.maxQuads * 4);
    this.tint = new Float32Array(this.maxQuads * 4 * 4);
    this.geo = new THREE.BufferGeometry();
    const idx = new Uint16Array(this.maxQuads * 6);
    for (let i = 0; i < this.maxQuads; i++) {
      const v = i * 4;
      idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    this.geo.setAttribute("aInk", new THREE.BufferAttribute(this.ink, 1));
    this.geo.setAttribute("aShadow", new THREE.BufferAttribute(this.shd, 1));
    this.geo.setAttribute("aTint", new THREE.BufferAttribute(this.tint, 4));

    this.dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.dummyTex.needsUpdate = true;
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      premultipliedAlpha: true,
      alphaTest: 0.04,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: this.dummyTex }, uHasMap: { value: 0 }, uTexSize: { value: new THREE.Vector2(512, 512) },
        uRim: { value: new THREE.Color(rimHex) }, uRimStrength: { value: 0.25 }, uInkWidth: { value: 0.85 },
        uShadowLift: { value: 3.25 }, uFlashHit: { value: 0 }, uLightDir: { value: new THREE.Vector2(0.75, 0.65) },
        uFogColor: { value: new THREE.Color("#0B1726") }, uFogDensity: { value: 0 }, uFogK: { value: 0.35 },
        uAlphaTest: { value: 0.04 }, uEyeGlow: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
  }

  setTexture(tex: THREE.Texture | null): void {
    this.material.uniforms.uMap.value = tex ?? this.dummyTex;
    this.material.uniforms.uHasMap.value = tex ? 1 : 0;
    const img = tex?.image as { width?: number; height?: number } | undefined;
    if (tex) this.material.uniforms.uTexSize.value.set(img?.width || 512, img?.height || 512);
  }

  setStyle(rimStrength: number, inkWidth: number, lightX: number, lightY = 0.7, shadowLift = 3.25, flashHit = 0): void {
    const u = this.material.uniforms;
    u.uRimStrength.value = rimStrength; u.uInkWidth.value = inkWidth;
    u.uLightDir.value.set(lightX, lightY); u.uShadowLift.value = shadowLift; u.uFlashHit.value = flashHit;
  }

  setFog(color?: THREE.Color, density = 0, fogK = 0.35): void {
    const u = this.material.uniforms;
    if (color) (u.uFogColor.value as THREE.Color).copy(color);
    u.uFogDensity.value = density;
    u.uFogK.value = fogK;
  }

  begin(): void { this.count = 0; }

  put(d: SpriteDraw): void {
    if (this.count >= this.maxQuads) return;
    const hw = d.w * 0.5, h = d.h, rx = d.rightX ?? 1, rz = d.rightZ ?? 0;
    const theta = d.theta ?? d.leanRad ?? 0;
    const c = Math.cos(theta), s = Math.sin(theta), z = d.z ?? 0;
    const u0 = d.flipX ? (d.u1 ?? 1) : (d.u0 ?? 0), u1 = d.flipX ? (d.u0 ?? 0) : (d.u1 ?? 1);
    const v0 = d.v0 ?? 0, v1 = d.v1 ?? 1;
    // Putar keempat sudut secara kaku di sekitar titik telapak kaki (cx, groundY) agar rasio tidak terdistorsi
    const pt = (lx: number, ly: number): [number, number, number] => {
      const px = lx * c - ly * s, py = lx * s + ly * c;
      return [d.cx + px * rx, d.groundY + py, z + px * rz];
    };
    const pts = [...pt(-hw, 0), ...pt(hw, 0), ...pt(hw, h), ...pt(-hw, h)];
    if (import.meta.env?.DEV && h > 0 && d.w > 0) {
      const drawnW = Math.hypot(pts[3] - pts[0], pts[4] - pts[1], pts[5] - pts[2]);
      const drawnH = Math.hypot(pts[9] - pts[0], pts[10] - pts[1], pts[11] - pts[2]);
      if (Math.abs((drawnW / drawnH) / (d.w / h) - 1) > 0.01) {
        console.warn(`[ANYA] rasio kotak tergambar menyimpang (${(drawnW / drawnH).toFixed(3)} vs ${(d.w / h).toFixed(3)})`);
      }
    }
    this.pushQuad(pts, [u0, v0, u1, v0, u1, v1, u0, v1], d.ink ?? 1, 0, d.tint ?? "#FFFFFF", d.alpha ?? 1);
  }

  putShadow(cx: number, groundY: number, w: number, h: number, slopeRad = 0, lightX = 0.75, alpha = 0.55, z = -0.02): void {
    if (this.count >= this.maxQuads) return;
    const sw = w * 1.45, sh = Math.max(0.09, h * 0.16), skew = -lightX * h * 0.32;
    const c = Math.cos(slopeRad), s = Math.sin(slopeRad), xL = -sw * 0.5, xR = sw * 0.5;
    this.pushQuad([
      cx + xL * c, groundY + xL * s - sh * 0.5, z,
      cx + xR * c, groundY + xR * s - sh * 0.5, z,
      cx + (xR + skew) * c, groundY + (xR + skew) * s + sh * 0.5, z,
      cx + (xL + skew) * c, groundY + (xL + skew) * s + sh * 0.5, z,
    ], [0, 0, 1, 0, 1, 1, 0, 1], 0, 1, "#040910", alpha);
  }

  private pushQuad(pts: number[], uvs: number[], ink: number, shd: number, hex: string, alpha: number): void {
    const i = this.count++;
    this.pos.set(pts, i * 12); this.uv.set(uvs, i * 8); this.tmpCol.set(hex);
    for (let k = 0; k < 4; k++) {
      this.ink[i * 4 + k] = ink; this.shd[i * 4 + k] = shd;
      const t = (i * 4 + k) * 4;
      this.tint[t] = this.tmpCol.r; this.tint[t + 1] = this.tmpCol.g; this.tint[t + 2] = this.tmpCol.b; this.tint[t + 3] = alpha;
    }
  }

  end(): void {
    for (const k of ["position", "uv", "aInk", "aShadow", "aTint"]) {
      (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
    }
    this.geo.setDrawRange(0, this.count * 6);
  }

  dispose(): void {
    this.dummyTex.dispose();
    this.geo.dispose();
    this.material.dispose();
  }
}
