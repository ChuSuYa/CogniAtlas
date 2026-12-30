varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vViewNormal;
varying vec3 vLocalPos;
varying vec4 vClipPos;

uniform float uTime;
uniform float uHover;

void main() {
  vLocalPos = position;
  vec3 pos = position;

  // Subtle organic breathing pulse when hovered
  float pulse = 1.0 + uHover * 0.018 * sin(uTime * 3.2 + position.y * 4.0);
  pos *= pulse;

  vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewNormal = normalize(normalMatrix * normal);

  vec4 clipPos = projectionMatrix * viewMatrix * worldPosition;
  vClipPos = clipPos;
  gl_Position = clipPos;
}
