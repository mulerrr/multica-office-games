// The billiard table. Its cushions and pockets are drawn from the numbers the physics uses, so a
// ball always turns where you see it turn. The cloth is at y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { metres } from '../shared/look.js';
import { CUSHIONS, DEPTH, HX, HZ, POCKETS, SPOT } from './physics.js';

export const OUT_X = HX + 0.19, OUT_Z = HZ + 0.19; // the wooden frame
export const RAIL = 0.052; // its height above the cloth
export const FLOOR = -0.83;
const PI = Math.PI;

export const COLORS = { wood: '#7a3f1e', dark: '#4a2412', cloth: '#2a7a45', brass: '#d9a441', cream: '#fff3d6', glow: '#ffd27a' };
const std = (color, roughness, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });

export function mesh(geometry, material, parent, [x, y, z] = [0, 0, 0], cast = true) {
  const o = new THREE.Mesh(geometry, material);
  o.position.set(x, y, z);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

function weave() {
  const size = 256, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i += 4) { const v = 222 + Math.random() * 33; data.set([v, v, v, 255], i); }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Shapes are drawn flat as (x, -z) and then laid down.
const laid = (geometry) => geometry.rotateX(-PI / 2);
const path = (points) => points.map(([x, z]) => new THREE.Vector2(x, -z));

// The frame's inner edge: along the backs of the cushions, and around every pocket.
function innerEdge(extra) {
  const bx = HX + DEPTH, bz = HZ + DEPTH, points = [], arcs = [];
  const order = [[1, 1], [0, 1], [-1, 1], [-1, -1], [0, -1], [1, -1]];
  for (const [sx, sz] of order) {
    const p = POCKETS.find((q) => Math.sign(q.x) === sx && Math.sign(q.z) === sz), r = p.r + extra;
    const reach = (gap) => Math.asin(gap / r); // how far past the pocket's middle the straight edge is met
    let from, to;
    if (sx) {
      const g = reach(bx - Math.abs(p.x)), start = [[1, 1], [-1, 1], [-1, -1], [1, -1]].findIndex(([a, b]) => a === sx && b === sz) * (PI / 2);
      from = start - (PI / 2 - g); to = start + PI - g;
    } else { const g = reach(bz - Math.abs(p.z)); from = sz > 0 ? g : PI + g; to = from + PI - 2 * g; }
    arcs.push({ p, r, from, to });
    for (let i = 0; i <= 28; i++) { const a = from + ((to - from) * i) / 28; points.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]); }
  }
  return { points, arcs };
}

// Wood along every rail, meeting at a slant in the corners, whatever triangles the frame is made of.
function mitred(material, tile) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRail;\nvarying vec3 vRailN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRail = position;\nvRailN = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>
varying vec3 vRail;
varying vec3 vRailN;
vec2 railUv() {
  bool alongX = abs(vRail.z) - ${HZ.toFixed(4)} > abs(vRail.x) - ${HX.toFixed(4)};
  float across = abs(vRailN.y) > 0.6 ? (alongX ? vRail.z : vRail.x) : vRail.y;
  return vec2(alongX ? vRail.x : vRail.z, across + (alongX ? 0.0 : 0.37)) / ${tile.toFixed(3)};
}
#define vMapUv railUv()
#define vNormalMapUv railUv()
#define vRoughnessMapUv railUv()`);
  };
  return material;
}

export function makeTable(look = null) {
  const table = new THREE.Group();
  const cloth = look ? look.material('felt', '#35824f', { tile: 0.055, bump: 0.12, envMapIntensity: 0.4 }) : std(COLORS.cloth, 0.95, { map: weave(), envMapIntensity: 0.4 });
  const wood = look ? mitred(look.material('walnut', '#d8b8a4', { roughness: 0.85 }), 1.1) : std(COLORS.wood, 0.38), dark = look ? look.material('walnut', '#b8a498') : std(COLORS.dark, 0.5);
  const grain = (geometry, along) => (look ? metres(geometry, along) : geometry);
  const brass = look ? look.material('brassy') : std(COLORS.brass, 0.28, { metalness: 0.85 }), cream = std(COLORS.cream, 0.4);
  const hole = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.9, envMapIntensity: 0.1, side: THREE.DoubleSide });

  const bed = new THREE.Shape(path([[-HX - 0.13, -HZ - 0.13], [HX + 0.13, -HZ - 0.13], [HX + 0.13, HZ + 0.13], [-HX - 0.13, HZ + 0.13]]));
  for (const p of POCKETS) bed.holes.push(new THREE.Path().absarc(p.x, -p.z, p.r, 0, PI * 2));
  mesh(laid(new THREE.ShapeGeometry(bed, 48)), cloth, table, undefined, false).name = 'cloth';

  for (const c of CUSHIONS) {
    const soft = { depth: 0.028, bevelEnabled: true, bevelSize: 0.003, bevelOffset: -0.003, bevelThickness: 0.003, bevelSegments: 2 };
    mesh(laid(new THREE.ExtrudeGeometry(new THREE.Shape(path(c)), soft)), cloth, table, [0, 0.019, 0]);
    // the darker wood under it, set back from the nose
    const nose = [c[1], c[2]], inX = c[1][0] === c[2][0] ? Math.sign(c[1][0]) * 0.02 : 0, inZ = c[1][1] === c[2][1] ? Math.sign(c[1][1]) * 0.02 : 0;
    const under = [c[0], ...nose.map(([x, z]) => [x + inX, z + inZ]), c[3]];
    mesh(laid(new THREE.ExtrudeGeometry(new THREE.Shape(path(under)), { depth: 0.02, bevelEnabled: false })), dark, table, undefined, false);
  }

  const { points, arcs } = innerEdge(0.004);
  const q = 0.07, frame = new THREE.Shape();
  frame.moveTo(-OUT_X + q, -OUT_Z);
  frame.lineTo(OUT_X - q, -OUT_Z); frame.quadraticCurveTo(OUT_X, -OUT_Z, OUT_X, -OUT_Z + q);
  frame.lineTo(OUT_X, OUT_Z - q); frame.quadraticCurveTo(OUT_X, OUT_Z, OUT_X - q, OUT_Z);
  frame.lineTo(-OUT_X + q, OUT_Z); frame.quadraticCurveTo(-OUT_X, OUT_Z, -OUT_X, OUT_Z - q);
  frame.lineTo(-OUT_X, -OUT_Z + q); frame.quadraticCurveTo(-OUT_X, -OUT_Z, -OUT_X + q, -OUT_Z);
  frame.holes.push(new THREE.Path(path(points)));
  mesh(laid(new THREE.ExtrudeGeometry(frame, { depth: RAIL + 0.068, bevelEnabled: true, bevelSize: 0.01, bevelOffset: -0.01, bevelThickness: 0.01, bevelSegments: 4, curveSegments: 14 })), wood, table, [0, -0.078, 0]);
  mesh(grain(new RoundedBoxGeometry(2 * OUT_X - 0.06, 0.16, 2 * OUT_Z - 0.06, 3, 0.03), 'x'), dark, table, [0, -0.19, 0]);

  for (const { p, r, from, to } of arcs) {
    mesh(new THREE.CylinderGeometry(p.r + 0.002, p.r * 0.85, 0.1, 40, 1, true), hole, table, [p.x, -0.052, p.z], false);
    mesh(laid(new THREE.CircleGeometry(p.r, 40)), hole, table, [p.x, -0.1, p.z], false);
    // a ring drawn flat runs the other way round once laid down
    const ring = new THREE.TorusGeometry(r + 0.006, 0.008, 10, 48, to - from).rotateZ(-to).rotateX(-PI / 2);
    mesh(ring, brass, table, [p.x, RAIL, p.z]);
  }

  const dot = new THREE.CylinderGeometry(0.008, 0.008, 0.003, 18);
  for (const s of [-1, 1]) {
    for (const k of [-3, -2, -1, 1, 2, 3]) mesh(dot, cream, table, [(k * HX) / 4, RAIL + 0.001, s * (HZ + 0.125)], false);
    for (const k of [-1, 0, 1]) mesh(dot, cream, table, [s * (HX + 0.125), RAIL + 0.001, (k * HZ) / 2], false);
  }
  const chalk = new THREE.MeshBasicMaterial({ color: COLORS.cream, transparent: true, opacity: 0.16, depthWrite: false });
  mesh(laid(new THREE.PlaneGeometry(0.004, 2 * HZ)), chalk, table, [-SPOT, 0.0006, 0], false);
  mesh(laid(new THREE.CircleGeometry(0.006, 20)), chalk, table, [SPOT, 0.0006, 0], false);

  for (const x of [-1.05, 0, 1.05]) for (const z of [-0.55, 0.55]) mesh(grain(new RoundedBoxGeometry(0.16, 0.6, 0.16, 3, 0.03), 'y'), dark, table, [x, -0.53, z]);
  return table;
}
