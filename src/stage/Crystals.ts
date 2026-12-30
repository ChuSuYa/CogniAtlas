import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import crystalVert from './shaders/crystal.vert.glsl?raw';
import crystalFrag from './shaders/crystal.frag.glsl?raw';

export interface CrystalStarInput {
  id: string;
  index: number;
  geometryIndex: number;
  entityKind: 'node' | 'card';
  color: string;
  populated: boolean;
  cardCount: number;
  masteredCount: number;
}

export interface CrystalScreenProjection {
  id: string;
  index: number;
  x: number;
  y: number;
  visible: boolean;
  depth: number;
  hovered: boolean;
  highlighted: boolean;
  connected: boolean;
  dimmed: boolean;
}

export interface CrystalCollisionEvent {
  worldPos: THREE.Vector3;
  colorA: string;
  colorB: string;
  indexA: number;
  indexB: number;
  intensity: number;
}

interface CrystalBody {
  star: CrystalStarInput;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  points: THREE.Points;
  pointsMat: THREE.ShaderMaterial;

  // Zero-G 3D floating & elastic collision physics
  homePos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  baseSpinAxis: THREE.Vector3;
  baseSpinSpeed: number;
  collisionRadius: number;
  mass: number;
  driftPhase: THREE.Vector3;
  driftFreq: THREE.Vector3;

  hoverAmount: number;
  hitFlash: number;
  currentScale: number;
  currentDissolve: number;
  currentOpacity: number;
}

const STAR_POINTS_VERT = `
attribute float aLit;
attribute float aSeed;
varying float vLit;
varying float vSeed;
uniform float uTime;
uniform float uPixelRatio;
uniform float uHover;

void main() {
  vLit = aLit;
  vSeed = aSeed;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  float pulse = 0.85 + 0.15 * sin(uTime * 2.4 + aSeed * 12.0);
  float baseSize = mix(2.2, 4.0, aLit) * (1.0 + uHover * 0.35) * pulse;
  gl_PointSize = clamp(baseSize * uPixelRatio * (12.0 / max(-mvPos.z, 1.0)), 1.5, 11.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

const STAR_POINTS_FRAG = `
precision highp float;
varying float vLit;
varying float vSeed;
uniform vec3 uAccent;
uniform float uOpacity;
uniform float uLightTheme;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.05, d);
  vec3 col = mix(vec3(0.45, 0.5, 0.58), mix(uAccent, vec3(1.0), 0.45) * 1.6, vLit);
  if (uLightTheme > 0.5) {
    col = mix(vec3(0.35, 0.35, 0.4), uAccent * 0.8, vLit);
  }
  float alpha = core * mix(0.28, 0.98, vLit) * uOpacity;
  gl_FragColor = vec4(col, alpha);
}
`;

function deterministicNoise3(x: number, y: number, z: number, seed: number): number {
  const s1 =
    Math.sin(x * 2.3 + seed * 1.7) *
    Math.cos(y * 2.1 - seed * 0.9) *
    Math.sin(z * 2.5 + seed * 0.4);
  const s2 = Math.sin((x + y) * 4.1 - seed) * Math.cos((y - z) * 3.7 + seed * 1.3);
  return s1 * 0.65 + s2 * 0.35;
}

function normalizeGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  nonIndexed.deleteAttribute('uv');
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  return nonIndexed;
}

function mergeNormalized(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepped = geos.map(normalizeGeometry);
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  for (const g of geos) g.dispose();
  if (!merged) {
    return new THREE.OctahedronGeometry(0.55, 0);
  }
  return merged;
}

function perturbGeometry(
  geo: THREE.BufferGeometry,
  seed: number,
  amplitude = 0.065
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length();
    if (len > 0.0001) {
      const n = deterministicNoise3(v.x, v.y, v.z, seed);
      v.multiplyScalar(1 + n * amplitude);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createStarGeometry(geomIdx: number, isConceptCard: boolean): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  let amp = 0.055;
  const idx = ((geomIdx % 20) + 20) % 20;

  switch (idx) {
    case 0: {
      geo = new THREE.OctahedronGeometry(0.56, 0);
      geo.scale(1, 1.3, 1);
      break;
    }
    case 1: {
      geo = new THREE.IcosahedronGeometry(0.58, 1);
      break;
    }
    case 2: {
      geo = new THREE.DodecahedronGeometry(0.58, 0);
      break;
    }
    case 3: {
      geo = new THREE.CylinderGeometry(0.42, 0.42, 1.18, 6, 3);
      break;
    }
    case 4: {
      geo = new THREE.TorusKnotGeometry(0.36, 0.13, 64, 12, 2, 3);
      amp = 0.03;
      break;
    }
    case 5: {
      const base = 0.56;
      geo = new THREE.BoxGeometry(base, base * 1.618, base / 1.618, 3, 4, 2);
      break;
    }
    case 6: {
      const top = new THREE.ConeGeometry(0.48, 0.72, 6, 2);
      top.translate(0, 0.36, 0);
      const bot = new THREE.ConeGeometry(0.48, 0.72, 6, 2);
      bot.rotateX(Math.PI);
      bot.translate(0, -0.36, 0);
      geo = mergeNormalized([top, bot]);
      break;
    }
    case 7: {
      const ring = new THREE.TorusGeometry(0.54, 0.1, 14, 36);
      ring.rotateX(Math.PI * 0.38);
      const core = new THREE.SphereGeometry(0.27, 18, 14);
      geo = mergeNormalized([ring, core]);
      amp = 0.03;
      break;
    }
    case 8: {
      const cyl = new THREE.CylinderGeometry(0.46, 0.46, 1.15, 18, 14);
      const p = cyl.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const ny = y / 0.575;
        const waist = 0.52 + 0.52 * ny * ny;
        const twist = ny * 1.15;
        const rx = (x * Math.cos(twist) - z * Math.sin(twist)) * waist;
        const rz = (x * Math.sin(twist) + z * Math.cos(twist)) * waist;
        p.setXYZ(i, rx, y, rz);
      }
      cyl.computeVertexNormals();
      geo = cyl;
      amp = 0.035;
      break;
    }
    case 9: {
      const r1 = new THREE.TorusGeometry(0.6, 0.055, 10, 36);
      const r2 = new THREE.TorusGeometry(0.42, 0.055, 10, 32);
      r2.rotateX(Math.PI * 0.28);
      const r3 = new THREE.TorusGeometry(0.24, 0.05, 10, 24);
      r3.rotateY(Math.PI * 0.35);
      geo = mergeNormalized([r1, r2, r3]);
      amp = 0.02;
      break;
    }
    case 10: {
      geo = new THREE.CapsuleGeometry(0.32, 0.56, 8, 16);
      amp = 0.04;
      break;
    }
    case 11: {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 8; i++) {
        const frac = i / 7;
        const y = (frac - 0.5) * 1.15;
        const a = frac * Math.PI * 2.2;
        const s1 = new THREE.SphereGeometry(0.115, 10, 8);
        s1.translate(Math.cos(a) * 0.3, y, Math.sin(a) * 0.3);
        const s2 = new THREE.SphereGeometry(0.115, 10, 8);
        s2.translate(Math.cos(a + Math.PI) * 0.3, y, Math.sin(a + Math.PI) * 0.3);
        parts.push(s1, s2);
      }
      geo = mergeNormalized(parts);
      amp = 0.02;
      break;
    }
    case 12: {
      const tet = new THREE.TetrahedronGeometry(0.76, 1);
      const pos = tet.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const maxR = 0.56;
        if (v.length() > maxR) v.setLength(maxR);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      tet.computeVertexNormals();
      geo = tet;
      amp = 0.04;
      break;
    }
    case 13: {
      const box = new THREE.BoxGeometry(0.86, 0.86, 0.86, 4, 4, 4);
      const pos = box.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const l1 = Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z);
        const limit = 0.96;
        if (l1 > limit) v.multiplyScalar(limit / l1);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      box.computeVertexNormals();
      geo = box;
      amp = 0.03;
      break;
    }
    case 14: {
      const tiers: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        const w = 0.95 - i * 0.21;
        const h = 0.23;
        const tier = new THREE.BoxGeometry(w, h, w);
        tier.translate(0, -0.35 + i * h, 0);
        tiers.push(tier);
      }
      geo = mergeNormalized(tiers);
      amp = 0.025;
      break;
    }
    case 15: {
      const shape = new THREE.Shape();
      const teeth = 10;
      const rIn = 0.38;
      const rOut = 0.54;
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = ((i + 0.25) / teeth) * Math.PI * 2;
        const a2 = ((i + 0.55) / teeth) * Math.PI * 2;
        const a3 = ((i + 0.8) / teeth) * Math.PI * 2;
        if (i === 0) shape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        else shape.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        shape.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
        shape.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
        shape.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
      }
      shape.closePath();
      const hole = new THREE.Path();
      hole.absarc(0, 0, 0.16, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      geo.center();
      amp = 0.02;
      break;
    }
    case 16: {
      const outer = new THREE.CylinderGeometry(0.58, 0.58, 0.22, 10, 1);
      const inner = new THREE.TorusGeometry(0.35, 0.09, 6, 10);
      inner.rotateX(Math.PI / 2);
      geo = mergeNormalized([outer, inner]);
      amp = 0.025;
      break;
    }
    case 17: {
      geo = new THREE.BoxGeometry(0.7, 0.7, 0.7, 2, 2, 2);
      geo.rotateX(Math.PI * 0.22);
      geo.rotateZ(Math.PI * 0.25);
      break;
    }
    case 18: {
      geo = new THREE.TetrahedronGeometry(0.68, 0);
      break;
    }
    case 19:
    default: {
      const star = new THREE.Shape();
      const spikes = 6;
      const rOuter = 0.58;
      const rInner = 0.26;
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) star.moveTo(x, y);
        else star.lineTo(x, y);
      }
      star.closePath();
      geo = new THREE.ExtrudeGeometry(star, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      geo.center();
      amp = 0.025;
      break;
    }
  }

  if (isConceptCard) {
    geo.scale(0.86, 0.86, 0.86);
  }
  return perturbGeometry(geo, idx * 3.17 + 1.0, amp);
}

function buildInnerStarPoints(
  count: number,
  seed: number,
  color: string,
  pixelRatio: number
): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const total = Math.max(count, 4);
  const positions = new Float32Array(total * 3);
  const lits = new Float32Array(total);
  const seeds = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / total);
    const theta = Math.PI * (1 + Math.sqrt(5)) * (i + seed * 3);
    const r = 0.1 + (((i * 73 + seed * 19) % 100) / 100) * 0.21;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    // Natural crystalline interior luminosity (no unlit/lit gamification)
    lits[i] = (i + seed) % 3 === 0 ? 1.0 : 0.72;
    seeds[i] = ((i * 31 + seed * 7) % 100) / 100;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aLit', new THREE.BufferAttribute(lits, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: STAR_POINTS_VERT,
    fragmentShader: STAR_POINTS_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uHover: { value: 0 },
      uAccent: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uLightTheme: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  return { points, material };
}

/**
 * Computes organic 3D zero-gravity equilibrium positions across an airy ellipsoid cloud
 * (no rigid circle track or wireframe lines), with guaranteed initial pairwise separation.
 */
function computeFloatingCloudAnchors(count: number): {
  anchors: THREE.Vector3[];
  preferredCameraDistance: number;
  bounds: THREE.Vector3;
} {
  const anchors: THREE.Vector3[] = [];
  let rx = 5.4;
  let ry = 2.1;
  let rz = 3.2;
  let preferredCameraDistance = 14.8;

  if (count <= 2) {
    rx = 2.8;
    ry = 0.85;
    rz = 1.4;
    preferredCameraDistance = 11.4;
  } else if (count <= 4) {
    rx = 3.7;
    ry = 1.35;
    rz = 2.0;
    preferredCameraDistance = 12.6;
  } else if (count <= 6) {
    rx = 4.6;
    ry = 1.85;
    rz = 2.5;
    preferredCameraDistance = 13.6;
  } else if (count <= 10) {
    rx = 5.75;
    ry = 2.25;
    rz = 3.35;
    preferredCameraDistance = 15.0;
  } else {
    rx = 6.7;
    ry = 2.75;
    rz = 3.9;
    preferredCameraDistance = 16.8;
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0.5 : i / count;
    // Spread organically across 3D azimuth + varied radial shells + smooth elevation waves
    const theta = i * goldenAngle + (i % 2 === 0 ? 0.22 : -0.18);
    const radialLayer = count <= 5 ? 0.86 : 0.62 + 0.38 * Math.sqrt((i + 0.65) / count);
    const x = Math.cos(theta) * rx * radialLayer;
    const z = Math.sin(theta) * rz * radialLayer;
    const yWave = Math.sin(frac * Math.PI * 2.5 + i * 1.15) * 0.72 + Math.cos(theta * 1.7) * 0.28;
    const y = THREE.MathUtils.clamp(yWave * ry, -ry * 0.88, ry * 0.92);
    anchors.push(new THREE.Vector3(x, y, z));
  }

  // Relax anchors iteratively in both 3D space AND camera-facing XY projection so
  // crystals float at rich Z depths while never starting occluded behind each other
  const minSep3D = count <= 6 ? 2.65 : 2.45;
  const minSepXY = count <= 6 ? 2.55 : 2.25;
  const delta = new THREE.Vector3();
  for (let pass = 0; pass < 26; pass++) {
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        delta.subVectors(anchors[j], anchors[i]);
        const d3 = delta.length();
        if (d3 < minSep3D) {
          if (d3 < 0.001) delta.set(1, 0.3, -0.4);
          delta.normalize().multiplyScalar((minSep3D - d3) * 0.5);
          anchors[i].sub(delta);
          anchors[j].add(delta);
        }

        // Camera-facing XY sightline de-overlap (slightly weighted vertically for crisp label clearance)
        const dx = anchors[j].x - anchors[i].x;
        const dy = (anchors[j].y - anchors[i].y) * 1.28;
        const dxy = Math.hypot(dx, dy);
        if (dxy < minSepXY) {
          const push = (minSepXY - dxy) * 0.48;
          const nx = dxy > 0.001 ? dx / dxy : Math.cos((i + j) * 1.7);
          const ny = dxy > 0.001 ? dy / dxy : Math.sin((i + j) * 1.7);
          anchors[i].x -= nx * push;
          anchors[i].y -= (ny * push) / 1.28;
          anchors[j].x += nx * push;
          anchors[j].y += (ny * push) / 1.28;
        }
      }
    }
    // Keep softly inside ellipsoid chamber
    for (const a of anchors) {
      a.x = THREE.MathUtils.clamp(a.x, -rx, rx);
      a.y = THREE.MathUtils.clamp(a.y, -ry, ry);
      a.z = THREE.MathUtils.clamp(a.z, -rz, rz);
    }
  }

  const bounds = new THREE.Vector3(rx + 2.0, ry + 1.5, rz + 1.8);
  return { anchors, preferredCameraDistance, bounds };
}

/**
 * Zero-Gravity Free-Floating & Interactive Collision Crystal Sea:
 * - Zero connecting lines, zero wireframe rings, pure suspended 3D glass artifacts
 * - Organic zero-G harmonic buoyancy + soft chamber restoring drift
 * - True 3D elastic sphere collisions between floating domains (momentum + spin transfer + glow flash)
 * - Interactive cursor wake nudges on brisk mouse sweeps + grab-drag-fling bowling into other crystals!
 */
export class CrystalSea {
  public readonly root = new THREE.Group();

  private bodies: CrystalBody[] = [];
  private bodiesById = new Map<string, CrystalBody>();
  private pickMeshes: THREE.Mesh[] = [];
  private bounds = new THREE.Vector3(7.6, 3.6, 5.0);

  private fluidDyeTexture: THREE.Texture;
  private pixelRatio: number;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private draggedId: string | null = null;
  private dragTargetLocal = new THREE.Vector3();
  private highlightedIds: Set<string> | null = null;
  private elapsed = 0;
  private isLightTheme = false;

  private readonly onCollision?: (ev: CrystalCollisionEvent) => void;

  // Scratch vectors to avoid per-frame allocations
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpD = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpRelVel = new THREE.Vector3();
  private readonly tmpTangent = new THREE.Vector3();
  private readonly tmpCamRight = new THREE.Vector3();
  private readonly tmpCamUp = new THREE.Vector3();
  private readonly tmpSweep = new THREE.Vector3();
  private readonly tmpRotAxis = new THREE.Vector3();
  private readonly invRootMat = new THREE.Matrix4();

  constructor(
    stars: CrystalStarInput[],
    fluidDyeTexture: THREE.Texture,
    pixelRatio: number,
    onCollision?: (ev: CrystalCollisionEvent) => void
  ) {
    this.fluidDyeTexture = fluidDyeTexture;
    this.pixelRatio = pixelRatio;
    this.onCollision = onCollision;

    this.root.position.y = 0.62;
    this.setConstellation(stars);
  }

  private clearCurrentConstellation(): void {
    for (const b of this.bodies) {
      b.pivot.parent?.remove(b.pivot);
      b.mesh.geometry.dispose();
      b.material.dispose();
      b.points.geometry.dispose();
      b.pointsMat.dispose();
    }
    this.bodies = [];
    this.bodiesById.clear();
    this.pickMeshes = [];
    this.draggedId = null;
  }

  /**
   * Rebuilds the zero-gravity floating crystal field for any recursive tree level
   * (Depth 0 disciplines -> branches -> ecosystems -> stacks -> fine-grained concepts).
   */
  public setConstellation(stars: CrystalStarInput[]): { preferredCameraDistance: number } {
    this.clearCurrentConstellation();
    this.hoveredId = null;
    this.selectedId = null;

    const { anchors, preferredCameraDistance, bounds } = computeFloatingCloudAnchors(stars.length);
    this.bounds.copy(bounds);

    stars.forEach((star, idx) => {
      const homePos = anchors[idx]?.clone() ?? new THREE.Vector3();
      const pivot = new THREE.Group();
      pivot.position.copy(homePos);

      const isConcept = star.entityKind === 'card';
      const geo = createStarGeometry(star.geometryIndex, isConcept);
      const mat = new THREE.ShaderMaterial({
        vertexShader: crystalVert,
        fragmentShader: crystalFrag,
        uniforms: {
          uFluidDye: { value: this.fluidDyeTexture },
          uAccent: { value: new THREE.Color(star.color) },
          uTime: { value: this.elapsed },
          uHover: { value: 0 },
          uLit: { value: star.populated ? 1.0 : 0.0 },
          uLightTheme: { value: this.isLightTheme ? 1.0 : 0.0 },
          uDissolve: { value: 0.0 },
          uOpacity: { value: 1.0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { starId: star.id, starIndex: star.index };
      pivot.add(mesh);

      const { points, material: pointsMat } = buildInnerStarPoints(
        star.cardCount,
        star.index + 1,
        star.color,
        this.pixelRatio
      );
      pointsMat.uniforms.uLightTheme.value = this.isLightTheme ? 1.0 : 0.0;
      pointsMat.blending = this.isLightTheme ? THREE.NormalBlending : THREE.AdditiveBlending;
      pivot.add(points);
      this.root.add(pivot);

      const baseSpinAxis = new THREE.Vector3(
        Math.sin(star.index * 2.1 + 0.5) * 0.42,
        1.0,
        Math.cos(star.index * 1.7 + 0.2) * 0.42
      ).normalize();
      const baseSpinSpeed = 0.14 + (star.index % 5) * 0.026;

      // Slight gentle initial zero-G drift velocity so the scene breathes alive immediately
      const initVel = new THREE.Vector3(
        Math.cos(idx * 2.4 + 0.7) * 0.22,
        Math.sin(idx * 1.9 + 1.1) * 0.16,
        Math.sin(idx * 2.9 - 0.5) * 0.18
      );

      const mass = isConcept
        ? 0.85
        : THREE.MathUtils.clamp(0.95 + Math.log10(Math.max(1, star.cardCount)) * 0.22, 0.9, 1.42);
      const collisionRadius = isConcept ? 0.78 : 0.9;

      const body: CrystalBody = {
        star,
        pivot,
        mesh,
        material: mat,
        points,
        pointsMat,
        homePos,
        pos: homePos.clone(),
        vel: initVel,
        angVel: baseSpinAxis.clone().multiplyScalar(baseSpinSpeed),
        baseSpinAxis,
        baseSpinSpeed,
        collisionRadius,
        mass,
        driftPhase: new THREE.Vector3(idx * 1.37, idx * 2.11 + 0.8, idx * 0.93 + 1.7),
        driftFreq: new THREE.Vector3(
          0.34 + (idx % 4) * 0.06,
          0.29 + ((idx + 1) % 5) * 0.05,
          0.26 + ((idx + 2) % 3) * 0.07
        ),
        hoverAmount: 0,
        hitFlash: 0,
        currentScale: 1,
        currentDissolve: 0,
        currentOpacity: 1,
      };

      this.bodies.push(body);
      this.bodiesById.set(star.id, body);
      this.pickMeshes.push(mesh);
    });

    return { preferredCameraDistance };
  }

  public getPickableMeshes(): THREE.Mesh[] {
    return this.pickMeshes;
  }

  public setFluidTexture(tex: THREE.Texture): void {
    this.fluidDyeTexture = tex;
    for (const b of this.bodies) {
      b.material.uniforms.uFluidDye.value = tex;
    }
  }

  public setTheme(isLight: boolean): void {
    this.isLightTheme = isLight;
    for (const b of this.bodies) {
      b.material.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
      b.pointsMat.uniforms.uLightTheme.value = isLight ? 1.0 : 0.0;
      b.pointsMat.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
      b.pointsMat.needsUpdate = true;
    }
  }

  public setHoveredStar(id: string | null): void {
    this.hoveredId = id;
  }

  public setSelectedStar(id: string | null): void {
    this.selectedId = id;
  }

  public setHighlightedStars(ids: Set<string> | null): void {
    this.highlightedIds = ids;
  }

  public getStarWorldPosition(starId: string, out = new THREE.Vector3()): THREE.Vector3 | null {
    const body = this.bodiesById.get(starId);
    if (!body) return null;
    body.pivot.getWorldPosition(out);
    return out;
  }

  /**
   * Begins physically grabbing a crystal so the user can drag & bowl it directly into other domains!
   */
  public startDragCrystal(starId: string, initialWorldPos: THREE.Vector3): void {
    const body = this.bodiesById.get(starId);
    if (!body) return;
    this.draggedId = starId;
    this.root.updateMatrixWorld(true);
    this.invRootMat.copy(this.root.matrixWorld).invert();
    this.dragTargetLocal.copy(initialWorldPos).applyMatrix4(this.invRootMat);
    body.hitFlash = Math.max(body.hitFlash, 0.45);
  }

  /**
   * Moves the grabbed crystal toward the pointer's 3D target point with physical momentum
   * so colliding into neighbors transfers crisp elastic impulse!
   */
  public moveDragCrystal(worldPos: THREE.Vector3): void {
    if (!this.draggedId) return;
    this.root.updateMatrixWorld(true);
    this.invRootMat.copy(this.root.matrixWorld).invert();
    this.dragTargetLocal.copy(worldPos).applyMatrix4(this.invRootMat);
    this.dragTargetLocal.x = THREE.MathUtils.clamp(
      this.dragTargetLocal.x,
      -this.bounds.x * 1.08,
      this.bounds.x * 1.08
    );
    this.dragTargetLocal.y = THREE.MathUtils.clamp(
      this.dragTargetLocal.y,
      -this.bounds.y * 1.08,
      this.bounds.y * 1.08
    );
    this.dragTargetLocal.z = THREE.MathUtils.clamp(
      this.dragTargetLocal.z,
      -this.bounds.z * 1.08,
      this.bounds.z * 1.08
    );
  }

  /**
   * Releases the dragged crystal, letting it fling freely through zero-G space with its live momentum.
   */
  public endDragCrystal(): void {
    if (!this.draggedId) return;
    const body = this.bodiesById.get(this.draggedId);
    if (body) {
      body.vel.clampLength(0, 14.5);
    }
    this.draggedId = null;
  }

  /**
   * Brisk mouse sweeps across the Star Sea physically brush & nudge nearby floating crystals,
   * setting off playful chain collisions without interfering with slow aiming/clicking!
   */
  public applyPointerSweepImpulse(
    ray: THREE.Ray,
    velNdcX: number,
    velNdcY: number,
    camera: THREE.PerspectiveCamera
  ): CrystalCollisionEvent | null {
    const speedNdc = Math.hypot(velNdcX, velNdcY);
    // Keep slow hover/aim steady so clicking any floating crystal is effortless;
    // brisk cursor sweeps physically push & spin crystals!
    if (speedNdc < 0.011) return null;

    this.root.updateMatrixWorld(true);
    this.tmpCamRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    this.tmpCamUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    this.tmpSweep
      .set(0, 0, 0)
      .addScaledVector(this.tmpCamRight, velNdcX)
      .addScaledVector(this.tmpCamUp, velNdcY);

    const sweepMag = this.tmpSweep.length();
    if (sweepMag < 1e-5) return null;
    this.tmpSweep.divideScalar(sweepMag);

    const strength = Math.min(4.6, (speedNdc - 0.008) * 58);
    let strongestEvent: CrystalCollisionEvent | null = null;

    for (const body of this.bodies) {
      if (body.star.id === this.draggedId) continue;
      body.pivot.getWorldPosition(this.tmpA);
      ray.closestPointToPoint(this.tmpA, this.tmpB);
      this.tmpC.subVectors(this.tmpA, this.tmpB);
      const dist = this.tmpC.length();
      const hitRange = body.collisionRadius + 0.62;

      if (dist < hitRange) {
        const falloff = Math.pow(1 - dist / hitRange, 1.15);
        // Blend cursor travel direction (70%) + radial push away from cursor ray (30%)
        if (dist > 0.001) this.tmpC.divideScalar(dist);
        else this.tmpC.copy(this.tmpSweep);

        this.tmpD
          .copy(this.tmpSweep)
          .multiplyScalar(0.72)
          .addScaledVector(this.tmpC, 0.28)
          .normalize();

        const impulse = (strength * falloff) / body.mass;
        body.vel.addScaledVector(this.tmpD, impulse);
        body.vel.clampLength(0, 14);

        // Add playful tumbling spin from cursor brush
        this.tmpRotAxis.crossVectors(this.tmpC, this.tmpSweep);
        if (this.tmpRotAxis.lengthSq() > 1e-4) {
          this.tmpRotAxis.normalize();
          body.angVel.addScaledVector(this.tmpRotAxis, impulse * 0.9);
          body.angVel.clampLength(0, 7.5);
        }

        const intensity = Math.min(1, impulse * 0.36);
        body.hitFlash = Math.min(1, body.hitFlash + intensity * 0.7);

        if (intensity > 0.18 && (!strongestEvent || intensity > strongestEvent.intensity)) {
          strongestEvent = {
            worldPos: this.tmpA.clone(),
            colorA: body.star.color,
            colorB: body.star.color,
            indexA: body.star.index,
            indexB: (body.star.index + 3) % 10,
            intensity,
          };
        }
      }
    }

    return strongestEvent;
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    opts: {
      reducedMotion: boolean;
      seaVisibility: number;
      dissolveProgress: number;
      scatterProgress: number;
      unfurlProgress: number;
    }
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    const damp = 1 - Math.exp(-clampedDt * 8.5);
    const unfurlScale = 0.48 + 0.52 * opts.unfurlProgress;
    const isPhysicsActive =
      !opts.reducedMotion && opts.seaVisibility > 0.15 && opts.scatterProgress < 0.25;

    // 1) Integrate zero-G floating buoyancy, soft restoring pull, drag, and grabbed-crystal tracking
    if (isPhysicsActive) {
      const linearDrag = Math.exp(-clampedDt * 1.05);
      const angularDamp = Math.exp(-clampedDt * 2.1);

      for (const body of this.bodies) {
        if (body.star.id === this.draggedId) {
          // Strong responsive spring follows pointer while preserving real collision velocity
          this.tmpA.subVectors(this.dragTargetLocal, body.pos);
          body.vel.copy(this.tmpA).multiplyScalar(14.5).clampLength(0, 16);
          body.pos.addScaledVector(body.vel, clampedDt);
        } else {
          // Organic zero-G harmonic buoyancy drift
          const driftX =
            body.homePos.x +
            Math.sin(this.elapsed * body.driftFreq.x + body.driftPhase.x) * 0.46;
          const driftY =
            body.homePos.y +
            Math.cos(this.elapsed * body.driftFreq.y + body.driftPhase.y) * 0.36;
          const driftZ =
            body.homePos.z +
            Math.sin(this.elapsed * body.driftFreq.z + body.driftPhase.z) * 0.44;

          // Gentle restoring pull so knocked crystals travel far & bounce around, then float back lazily
          const springK = 0.46 / body.mass;
          body.vel.x += (driftX - body.pos.x) * springK * clampedDt;
          body.vel.y += (driftY - body.pos.y) * springK * clampedDt;
          body.vel.z += (driftZ - body.pos.z) * springK * clampedDt;

          body.vel.multiplyScalar(linearDrag);
          body.vel.clampLength(0, 15);
          body.pos.addScaledVector(body.vel, clampedDt);
        }

        // Soft invisible 3D glass chamber bounce so fast-flung crystals rebound crisply into view
        const restitutionWall = 0.78;
        if (body.pos.x > this.bounds.x) {
          body.pos.x = this.bounds.x;
          if (body.vel.x > 0) body.vel.x = -body.vel.x * restitutionWall;
        } else if (body.pos.x < -this.bounds.x) {
          body.pos.x = -this.bounds.x;
          if (body.vel.x < 0) body.vel.x = -body.vel.x * restitutionWall;
        }

        if (body.pos.y > this.bounds.y) {
          body.pos.y = this.bounds.y;
          if (body.vel.y > 0) body.vel.y = -body.vel.y * restitutionWall;
        } else if (body.pos.y < -this.bounds.y) {
          body.pos.y = -this.bounds.y;
          if (body.vel.y < 0) body.vel.y = -body.vel.y * restitutionWall;
        }

        if (body.pos.z > this.bounds.z) {
          body.pos.z = this.bounds.z;
          if (body.vel.z > 0) body.vel.z = -body.vel.z * restitutionWall;
        } else if (body.pos.z < -this.bounds.z) {
          body.pos.z = -this.bounds.z;
          if (body.vel.z < 0) body.vel.z = -body.vel.z * restitutionWall;
        }

        // Guard against any numerical anomaly
        if (!Number.isFinite(body.pos.x) || !Number.isFinite(body.pos.y) || !Number.isFinite(body.pos.z)) {
          body.pos.copy(body.homePos);
          body.vel.set(0, 0, 0);
        }

        // Smoothly damp tumbling collision spin back toward serene idle rotation
        this.tmpB.copy(body.baseSpinAxis).multiplyScalar(body.baseSpinSpeed);
        body.angVel.lerp(this.tmpB, 1 - angularDamp);
      }

      // 2) Pairwise 3D Elastic Crystal-to-Crystal Collision Solver!
      const count = this.bodies.length;
      for (let i = 0; i < count; i++) {
        const a = this.bodies[i];
        for (let j = i + 1; j < count; j++) {
          const b = this.bodies[j];
          this.tmpNormal.subVectors(b.pos, a.pos);
          const dist = this.tmpNormal.length();
          const minDist = a.collisionRadius + b.collisionRadius + 0.14;

          if (dist < minDist) {
            if (dist > 1e-4) {
              this.tmpNormal.divideScalar(dist);
            } else {
              this.tmpNormal.set(1, 0.25, -0.35).normalize();
            }

            const overlap = minDist - dist;
            const invMassA = a.star.id === this.draggedId ? 0.12 : 1 / a.mass;
            const invMassB = b.star.id === this.draggedId ? 0.12 : 1 / b.mass;
            const invSum = invMassA + invMassB;

            // Positional correction so crystal meshes never clip into each other
            a.pos.addScaledVector(this.tmpNormal, -overlap * (invMassA / invSum));
            b.pos.addScaledVector(this.tmpNormal, overlap * (invMassB / invSum));

            // Relative velocity along collision normal
            this.tmpRelVel.subVectors(b.vel, a.vel);
            const vn = this.tmpRelVel.dot(this.tmpNormal);

            if (vn < 0) {
              const restitution = 0.86;
              const impulseMag = (-(1 + restitution) * vn) / invSum;

              a.vel.addScaledVector(this.tmpNormal, -impulseMag * invMassA);
              b.vel.addScaledVector(this.tmpNormal, impulseMag * invMassB);

              // Tangential spin kick so colliding crystals visibly tumble & deflect
              this.tmpTangent
                .copy(this.tmpRelVel)
                .addScaledVector(this.tmpNormal, -vn);
              this.tmpRotAxis.crossVectors(this.tmpNormal, this.tmpTangent);
              const spinKick = Math.min(4.2, Math.abs(vn) * 0.52);
              if (this.tmpRotAxis.lengthSq() > 1e-5) {
                this.tmpRotAxis.normalize();
              } else {
                this.tmpRotAxis.set(-this.tmpNormal.y, this.tmpNormal.x, 0.35).normalize();
              }
              a.angVel.addScaledVector(this.tmpRotAxis, spinKick);
              b.angVel.addScaledVector(this.tmpRotAxis, -spinKick);
              a.angVel.clampLength(0, 8.0);
              b.angVel.clampLength(0, 8.0);

              const impact = Math.min(1, Math.abs(vn) / 6.0);
              if (impact > 0.08) {
                a.hitFlash = Math.min(1, a.hitFlash + 0.35 + impact * 0.65);
                b.hitFlash = Math.min(1, b.hitFlash + 0.35 + impact * 0.65);

                if (this.onCollision) {
                  const midWorld = this.tmpA
                    .addVectors(a.pos, b.pos)
                    .multiplyScalar(0.5)
                    .add(this.root.position)
                    .clone();
                  this.onCollision({
                    worldPos: midWorld,
                    colorA: a.star.color,
                    colorB: b.star.color,
                    indexA: a.star.index,
                    indexB: b.star.index,
                    intensity: impact,
                  });
                }
              }
            }
          }
        }
      }
    }

    // 3) Sync transforms, shader uniforms, hover pop & impact flash
    for (const body of this.bodies) {
      const isHovered =
        (this.hoveredId === body.star.id || this.draggedId === body.star.id) &&
        opts.seaVisibility > 0.4;
      const isSelected = this.selectedId === body.star.id;
      const filterActive = this.highlightedIds !== null;
      const isHighlighted = filterActive && this.highlightedIds!.has(body.star.id);
      const isDimmedByFilter = filterActive && !isHighlighted;

      const targetHover = isHovered ? 1 : isHighlighted ? 0.62 : 0;
      body.hoverAmount += (targetHover - body.hoverAmount) * damp;
      body.hitFlash = Math.max(0, body.hitFlash - clampedDt * 2.6);

      // Scatter gently outward only during Card Wall entrance transition
      const scatterScale = isSelected ? 1 : 1 + opts.scatterProgress * 0.55;
      body.pivot.position.set(
        body.pos.x * unfurlScale * scatterScale,
        body.pos.y * unfurlScale * scatterScale,
        body.pos.z * unfurlScale * scatterScale
      );

      // Subtle camera-facing hover pull only when hovered & not being dragged
      if (body.hoverAmount > 0.002 && this.draggedId !== body.star.id) {
        body.pivot.getWorldPosition(this.tmpA);
        this.tmpB.subVectors(camera.position, this.tmpA).normalize();
        body.pivot.position.addScaledVector(this.tmpB, 0.38 * body.hoverAmount);
      }

      const targetScale =
        (isDimmedByFilter
          ? 0.86
          : 1 + 0.14 * body.hoverAmount + 0.13 * body.hitFlash) *
        (0.55 + 0.45 * opts.unfurlProgress);
      body.currentScale += (targetScale - body.currentScale) * damp;
      body.pivot.scale.setScalar(body.currentScale);

      if (!opts.reducedMotion) {
        const angSpeed = body.angVel.length();
        if (angSpeed > 1e-4) {
          this.tmpRotAxis.copy(body.angVel).divideScalar(angSpeed);
          body.mesh.rotateOnAxis(this.tmpRotAxis, angSpeed * clampedDt);
        }
        body.points.rotation.y += body.baseSpinSpeed * 0.5 * clampedDt;
      }

      const targetDissolve = isSelected ? opts.dissolveProgress : 0;
      const alphaMod = isDimmedByFilter ? 0.2 : 1.0;
      const targetOpacity = isSelected
        ? opts.seaVisibility > 0.01
          ? 1
          : 0
        : opts.seaVisibility *
          opts.unfurlProgress *
          Math.max(0, 1 - opts.scatterProgress * 1.4) *
          alphaMod;

      body.currentDissolve = targetDissolve;
      body.currentOpacity += (targetOpacity - body.currentOpacity) * Math.min(1, damp * 1.4);

      const visualGlow = Math.min(1.25, body.hoverAmount + body.hitFlash * 0.72);
      body.material.uniforms.uTime.value = this.elapsed;
      body.material.uniforms.uHover.value = visualGlow;
      body.material.uniforms.uDissolve.value = body.currentDissolve;
      body.material.uniforms.uOpacity.value = body.currentOpacity;

      body.pointsMat.uniforms.uTime.value = this.elapsed;
      body.pointsMat.uniforms.uHover.value = visualGlow;
      body.pointsMat.uniforms.uOpacity.value = body.currentOpacity * (1 - body.currentDissolve);

      body.pivot.visible = body.currentOpacity > 0.01 && body.currentDissolve < 0.99;
    }

    this.root.updateMatrixWorld(true);
  }

  public projectLabels(
    camera: THREE.PerspectiveCamera,
    viewportW: number,
    viewportH: number
  ): CrystalScreenProjection[] {
    const out: CrystalScreenProjection[] = [];
    const pos = new THREE.Vector3();

    for (const body of this.bodies) {
      const filterActive = this.highlightedIds !== null;
      const isHighlighted = filterActive && this.highlightedIds!.has(body.star.id);
      const isDimmed = filterActive && !isHighlighted;

      if (!body.pivot.visible || body.currentOpacity < 0.08) {
        out.push({
          id: body.star.id,
          index: body.star.index,
          x: -9999,
          y: -9999,
          visible: false,
          depth: 99,
          hovered: false,
          highlighted: false,
          connected: false,
          dimmed: false,
        });
        continue;
      }

      body.pivot.getWorldPosition(pos);
      pos.y -= 0.86;
      pos.project(camera);

      const inFront = pos.z >= -1 && pos.z <= 1;
      const sx = (pos.x * 0.5 + 0.5) * viewportW;
      const sy = (-pos.y * 0.5 + 0.5) * viewportH;

      out.push({
        id: body.star.id,
        index: body.star.index,
        x: sx,
        y: sy,
        visible: inFront && sx > -80 && sx < viewportW + 80 && sy > 44 && sy < viewportH + 40,
        depth: pos.z,
        hovered: this.hoveredId === body.star.id || this.draggedId === body.star.id,
        highlighted: isHighlighted,
        connected: body.hitFlash > 0.2,
        dimmed: isDimmed,
      });
    }

    return out;
  }

  public dispose(): void {
    this.clearCurrentConstellation();
  }
}
