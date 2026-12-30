// Stable Fluids — Advection & Splat & Curl & Vorticity & Divergence & Pressure & Gradient
// Reimplemented for Three.js WebGLRenderTarget based on Jos Stam's Stable Fluids
// and Pavel Dobryakov's WebGL Fluid Simulation (MIT License).

precision highp float;
varying vec2 vUv;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform float dt;
uniform float dissipation;

void main() {
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  vec4 result = dissipation * texture2D(uSource, coord);
  gl_FragColor = result;
}
