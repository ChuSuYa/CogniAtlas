precision highp float;
varying vec2 vUv;
uniform sampler2D uDye;
uniform vec3 uBaseColor;
uniform vec3 uAccentColor;
uniform float uTime;
uniform float uLightTheme;
uniform float uDomainTint;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float softNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 dye = texture2D(uDye, vUv).rgb;

  // Subtle living ambient nebula flow so the canvas never holds a flat static gradient
  vec2 flowUv = vUv * 2.6 + vec2(uTime * 0.025, -uTime * 0.018);
  float n1 = softNoise(flowUv);
  float n2 = softNoise(flowUv * 1.85 - vec2(uTime * 0.02, uTime * 0.03));
  float drift = smoothstep(0.22, 0.88, n1 * 0.6 + n2 * 0.4);

  // Subtle radial falloff keeping corners deep and cinematic
  float radial = 1.0 - smoothstep(0.15, 0.95, length(vUv - 0.5));
  vec3 ambientTint = uAccentColor * (0.045 + 0.075 * uDomainTint) * drift * (0.45 + 0.55 * radial);

  if (uLightTheme > 0.5) {
    // Light theme (典藏): warm archival paper with delicate mineral ink-wash bloom (墨色与矿彩晕染)
    float dyeLum = clamp(dot(dye, vec3(0.299, 0.587, 0.114)) * 1.45, 0.0, 0.72);
    vec3 inkColor = mix(vec3(0.22, 0.23, 0.26), uAccentColor * 0.72, 0.46 + 0.42 * uDomainTint);
    float wash = clamp(
      dyeLum * 0.68 + drift * (0.065 + 0.145 * uDomainTint) * (0.5 + 0.5 * radial),
      0.0,
      0.44
    );
    vec3 col = mix(uBaseColor, inkColor, wash);
    gl_FragColor = vec4(col, 1.0);
  } else {
    // Dark theme (影院级暗场): deep #050608 void with soft liquid colored light
    vec3 col = uBaseColor + ambientTint + dye * 0.72;
    gl_FragColor = vec4(col, 1.0);
  }
}
