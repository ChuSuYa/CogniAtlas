precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uAccent;
uniform vec2 uPointer;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = vUv * 2.4;
  float t = uTime * 0.14;
  vec2 q = vec2(fbm(p + vec2(t, 0.0)), fbm(p + vec2(5.2, -t * 0.8)));
  float f = fbm(p + 2.2 * q + vec2(0.0, t * 0.5));
  float ptr = exp(-dot(vUv - uPointer, vUv - uPointer) * 14.0);
  float glow = smoothstep(0.28, 0.92, f) * 0.42 + ptr * 0.22;
  vec3 col = uAccent * glow;
  gl_FragColor = vec4(col, 1.0);
}
