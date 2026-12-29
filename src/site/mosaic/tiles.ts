import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* The two tiles of the "star and cross" wall, the oldest tiled pattern of the region: an eight-pointed star
   and the cross that is left between four stars. One unit is the distance between two stars.
   Each tile is a real body: a bevelled clay slab, glazed on the front with a painted ornament (drawn in the
   shader, so it is sharp at any size) and with a piece of a photo on the back. */

const R = 0.5; // the star touches its neighbours with its tips
const INNER = (R * Math.cos(Math.PI / 4)) / Math.cos(Math.PI / 8);
const at = (r: number, deg: number): [number, number] => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];

function starPoints(): [number, number][] {
  return Array.from({ length: 16 }, (_, i) => at(i % 2 ? INNER : R, i * 22.5));
}

/** what is left between four stars, seen from its own centre */
function crossPoints(): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    // the star below left, then the others by quarter turns
    for (const [r, deg] of [[R, 90], [INNER, 67.5], [R, 45], [INNER, 22.5]] as const) {
      const [x, y] = at(r, deg), a = (k * Math.PI) / 2, px = x - 0.5, py = y - 0.5;
      out.push([px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)]);
    }
  }
  return out;
}

export const DEPTH = 0.15;

function slab(points: [number, number][]) {
  const s = 0.93; // room for the bevel and the joint
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * s, y * s)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: DEPTH - 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.018, bevelSegments: 3, steps: 1 });
  g.translate(0, 0, -(DEPTH - 0.05) / 2);
  g.deleteAttribute("uv");
  return toCreasedNormals(g, 0.7);
}

export const starGeometry = () => slab(starPoints());
export const crossGeometry = () => slab(crossPoints());

/** soft daylight from tall windows, for the reflections in the glaze */
export function daylight(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const box = (w: number, h: number, x: number, y: number, z: number, c: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  scene.background = new THREE.Color(0x6d7886);
  box(2.2, 8, -6, 4, 7, 0xfff4e2, 16);
  box(2.2, 8, -1.5, 5, 8, 0xffffff, 13);
  box(8, 2, 6, 8, 5, 0xe7f1ff, 5);
  box(14, 6, 0, -9, 6, 0x9db7d6, 1.4);
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(scene, 0.02).texture;
  gen.dispose();
  return tex;
}

const COMMON = /* glsl */ `
varying vec2 vP; varying float vNz; varying float vZ; varying vec3 vField; varying vec3 vPaint; varying vec4 vPic; varying float vSeed; varying float vPx;
`;

/** `kind` 0: star, 1: cross */
export function glaze(kind: 0 | 1, uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec3 aField; attribute vec3 aPaint; attribute vec4 aPic; attribute vec2 aMisc;\n${COMMON}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvP = position.xy / 0.93; vZ = position.z; vNz = normal.z; vField = aField; vPaint = aPaint; vPic = aPic; vSeed = aMisc.x; vPx = aMisc.y;`);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
${COMMON}
uniform sampler2D uPhoto; uniform float uAspect;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float sq(vec2 p){ p = abs(p); return (p.x + p.y - .5) * .7071; }           // the square on its tip, reaching .5
float star(vec2 p){ return min(sq(p), sq(rot(.785398) * p)); }
float crossS(vec2 p){ p = abs(p); return -star(p - .5); }
float petal(vec2 p, float a, float b, float w){ p.x -= (a+b)*.5; float l = (b-a)*.5; p = abs(p); float r = (l*l + w*w) / (2.*w); return length(vec2(p.x, p.y + r - w)) - r; }
float band(float d, float at, float w){ return abs(d - at) - w; }
/* the painted lines: below zero is paint */
float ornament(vec2 p, out float dots){
  float r = length(p), a = atan(p.y, p.x); dots = 1.;
  if (${kind} == 0) {
    float d = star(p);
    float o = band(d, -.048, .0085);
    float k = 6.2831853 / 8., f = mod(a + k*.5, k) - k*.5; vec2 q = r * vec2(cos(f), sin(f));
    o = min(o, petal(q, .085, .285, .036));
    float g = mod(a, k) - k*.5; vec2 h = r * vec2(cos(g), sin(g));
    o = min(o, band(petal(h, .15, .31, .05), 0., .0045));
    o = min(o, band(r, .066, .008));
    dots = min(length(h - vec2(.247, 0.)) - .0135, r - .034);
    return o;
  }
  float d = crossS(p);
  float o = band(d, -.044, .0085);
  float k = 1.5707963, f = mod(a + k*.5, k) - k*.5; vec2 q = r * vec2(cos(f), sin(f));
  o = min(o, petal(q, .05, .235, .034));
  o = min(o, band(petal(q, .05, .33, .062), 0., .0045));
  dots = min(length(q - vec2(.3, 0.)) - .0125, r - .03);
  return o;
}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
float front = smoothstep(.35, .8, vNz), back = smoothstep(.35, .8, -vNz);
float dots; float orn = ornament(vP, dots);
float aa = max(fwidth(vP.x) + fwidth(vP.y), .0008) * .75;
float detail = smoothstep(26., 80., vPx);
float line = (1. - smoothstep(-aa, aa, orn)) * mix(.22, 1., detail);
float dot2 = (1. - smoothstep(-aa, aa, dots)) * detail;
float edge = ${kind} == 0 ? star(vP) : crossS(vP);
vec2 np = vP * 3.1 + vSeed * 37.;
float cloud = noise(np) * .65 + noise(np * 2.7) * .35;
// the glaze pools: thin and light at the edge, deep in the middle, never quite even
vec3 field = vField * (.9 + .2 * fract(vSeed * 13.7)) * mix(.68, 1.22, cloud) * mix(1.3, .94, smoothstep(-.012, -.07, edge));
vec3 paint = vPaint * mix(.93, 1.05, noise(np * 5.));
vec3 glazeC = mix(field, paint, line);
glazeC = mix(glazeC, mix(vec3(.79, .36, .035), paint, .15), dot2);
vec3 clay = mix(vec3(.50, .27, .155), vec3(.64, .38, .235), noise(vP * 40. + vZ * 90.));
vec2 uv = vPic.xy + vec2(-vP.x, vP.y) * vPic.zw;
vec3 photo = vPic.z > 0. ? texture2D(uPhoto, uv).rgb : clay;
diffuseColor.rgb = mix(clay, glazeC, front);
diffuseColor.rgb = mix(diffuseColor.rgb, photo, back);
`,
      )
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(.95, mix(.34, .5, line), front); roughnessFactor = mix(roughnessFactor, .55, back);`)
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
// hand-made: the surface is a little wavy and the painted lines stand up from it
{
  float e = .012; vec2 w = vP * 4.2 + vSeed * 19.;
  vec2 g = vec2(noise(w + vec2(e*8., 0.)) - noise(w - vec2(e*8., 0.)), noise(w + vec2(0., e*8.)) - noise(w - vec2(0., e*8.)));
  float dd; float rel = .004; vec2 l = vec2(
    smoothstep(rel, -rel, ornament(vP + vec2(.004, 0.), dd)) - smoothstep(rel, -rel, ornament(vP - vec2(.004, 0.), dd)),
    smoothstep(rel, -rel, ornament(vP + vec2(0., .004), dd)) - smoothstep(rel, -rel, ornament(vP - vec2(0., .004), dd)));
  vec3 bump = normalMatrix2 * vec3(-g * .5 - l * .3 * detail, 0.);
  normal = normalize(normal + bump * front);
}
`,
      )
      .replace("#include <clearcoat_normal_fragment_begin>", `vec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, .8));`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\nmaterial.clearcoat *= max(front, back * .25);`)
      .replace("void main() {", `varying vec3 vAx; varying vec3 vAy;\nvoid main() {\n mat3 normalMatrix2 = mat3(normalize(vAx), normalize(vAy), vec3(0.));`);
    s.vertexShader = s.vertexShader
      .replace("void main() {", "varying vec3 vAx; varying vec3 vAy;\nvoid main() {")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n{ mat3 im = mat3(modelViewMatrix) * mat3(instanceMatrix); vAx = im[0]; vAy = im[1]; }`);
  };
  m.customProgramCacheKey = () => `tile${kind}`;
  return m;
}
