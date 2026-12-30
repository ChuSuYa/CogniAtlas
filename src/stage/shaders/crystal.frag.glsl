precision highp float;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vViewNormal;
varying vec3 vLocalPos;
varying vec4 vClipPos;

uniform sampler2D uFluidDye;
uniform vec3 uAccent;
uniform float uTime;
uniform float uHover;
uniform float uLit;          // 1.0 = populated domain, 0.0 = pending ("待点亮")
uniform float uLightTheme;   // 1.0 = light archival theme, 0.0 = dark theme
uniform float uDissolve;     // 0.0 -> 1.0 noise dissolve during camera fly-through
uniform float uOpacity;      // global fade for non-selected crystals during transition

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

// Cosine palette thin-film iridescence (Section 3.3)
vec3 iridescence(float angle) {
  vec3 a = vec3(0.5);
  vec3 b = vec3(0.5);
  vec3 c = vec3(1.0, 1.0, 1.0);
  vec3 d = vec3(0.0, 0.33, 0.67);
  return a + b * cos(6.28318 * (c * angle + d));
}

vec3 desaturate(vec3 col, float satFactor) {
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  return mix(vec3(luma), col, satFactor);
}

void main() {
  // Noise dissolve when camera passes through crystal surface (600-900ms)
  float dissolveNoise = noise3(vLocalPos * 4.5 + vec3(0.0, uTime * 0.25, 0.0));
  if (uDissolve > 0.001) {
    if (dissolveNoise < uDissolve) discard;
  }

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Fresnel rim: pow(1 - dot(N, V), 3.0), doubled on hover (Section 3.3)
  float fresnel = pow(1.0 - ndotv, 3.0);
  float fresnelBoost = mix(1.0, 2.0, uHover);

  // Screen-space pseudo-refraction sampling FluidMist dye texture (offset strength 0.08)
  vec2 screenUv = (vClipPos.xy / max(vClipPos.w, 0.0001)) * 0.5 + 0.5;
  vec2 refrUv = clamp(screenUv + vViewNormal.xy * 0.08, 0.002, 0.998);
  vec3 fluidSample = texture2D(uFluidDye, refrUv).rgb;

  // Faceted specular highlight from top-right studio key light + subtle rim light
  vec3 L1 = normalize(vec3(0.55, 0.85, 0.65));
  vec3 H1 = normalize(L1 + V);
  float spec = pow(max(dot(N, H1), 0.0), 42.0);
  float facetShade = 0.55 + 0.45 * max(dot(N, L1), 0.0);

  // Thin-film iridescence (strength 0.35)
  vec3 irid = iridescence(ndotv * 1.45 + vViewNormal.x * 0.22 + uTime * 0.04);

  // Frosted micro-noise for pending domains & light-theme glass
  float frost = noise3(vLocalPos * 26.0);

  vec3 color;
  float alpha;

  if (uLightTheme > 0.5) {
    // Light theme (典藏): tactile translucent mineral-glass specimen + refined ink-line rim contour
    vec3 litPigment = mix(vec3(0.92, 0.90, 0.86), uAccent * 0.88, 0.54);
    vec3 pendingStone = vec3(0.76, 0.74, 0.70);
    vec3 glassBase = mix(pendingStone, litPigment, uLit);
    glassBase += (frost - 0.5) * 0.05;
    glassBase = mix(glassBase, fluidSample * 0.45 + glassBase * 0.55, 0.22);

    vec3 inkEdge = mix(
      vec3(0.24, 0.25, 0.29),
      mix(vec3(0.12, 0.13, 0.16), uAccent * 0.48, 0.62 + 0.25 * uHover),
      uLit
    );
    float contour = smoothstep(0.14, 0.72, fresnel * fresnelBoost);
    float shade = 0.76 + 0.24 * facetShade;
    color = mix(glassBase * shade, inkEdge, contour * mix(0.68, 0.84, uLit));
    color += vec3(1.0) * spec * 0.42;
    alpha = mix(mix(0.46, 0.72, uLit), mix(0.82, 0.96, uLit), contour);
  } else {
    // Dark theme: translucent refractive crystal with Fresnel accent rim & iridescence
    vec3 bodyCol = mix(vec3(0.03, 0.04, 0.06), uAccent * 0.28, 0.38) * facetShade;
    bodyCol += fluidSample * 1.25;
    bodyCol += irid * (0.35 * (0.25 + 0.75 * fresnel)) * uLit;

    vec3 rimCol = uAccent * fresnel * fresnelBoost * 1.38;
    vec3 specCol = mix(vec3(1.0), uAccent, 0.35) * spec * 0.65;

    color = bodyCol + rimCol + specCol;

    // Pending ("待点亮") domain: saturation * 0.15, luminance * 0.4 + frosted noise (Section 3.3)
    if (uLit < 0.5) {
      vec3 muted = desaturate(color, 0.15) * 0.4;
      muted += vec3(0.08, 0.09, 0.11) * (0.55 + 0.45 * frost) * (0.35 + 0.65 * fresnel);
      muted += uAccent * fresnel * 0.18 * (0.4 + uHover);
      color = muted;
      alpha = mix(0.34, 0.68, fresnel);
    } else {
      // Populated translucent crystal
      alpha = mix(0.28, 0.92, clamp(fresnel * fresnelBoost + spec * 0.4, 0.0, 1.0));
    }
  }

  // Luminous dissolve seam during camera fly-through
  if (uDissolve > 0.001) {
    float edge = 1.0 - smoothstep(0.0, 0.09, dissolveNoise - uDissolve);
    color += uAccent * edge * 2.2 * (1.0 - uLightTheme * 0.7);
  }

  gl_FragColor = vec4(color, alpha * uOpacity);
}
