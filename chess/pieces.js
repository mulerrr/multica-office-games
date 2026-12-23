// The chess pieces on the office's board, the marks on the squares, and moving them.
// The board and its squares come from the office (blender/office_template.py, game_table): squares of
// 0.06 m, a1 at x -0.21, z +0.21 here (white on +z, side 0). The group turns by π when black is on side 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { metres, turnedMetres } from '../shared/look.js';

export const SQUARE = 0.06;
const at = (i) => (i - 3.5) * SQUARE;
export const centre = (sq) => ({ x: at(sq & 7), z: -at(sq >> 3) });
const SLIDE = 0.25, HOP = 0.04;
const ease = (t) => t * t * (3 - 2 * t);

// The same shapes as the office's: (radius, height) from the bottom up.
const FOOT = [[0.019, 0], [0.019, 0.006], [0.013, 0.009]];
const SHAPES = {
  p: [...FOOT.slice(0, 2), [0.012, 0.008], [0.007, 0.022], [0.011, 0.024], [0.004, 0.026]],
  r: [...FOOT, [0.011, 0.034], [0.015, 0.036], [0.015, 0.045]],
  n: [...FOOT, [0.012, 0.016]],
  b: [...FOOT, [0.007, 0.035], [0.011, 0.037], [0.004, 0.039]],
  q: [[0.02, 0], [0.02, 0.006], [0.013, 0.01], [0.008, 0.045], [0.014, 0.05], [0.012, 0.058]],
  k: [[0.021, 0], [0.021, 0.006], [0.014, 0.01], [0.008, 0.048], [0.014, 0.053], [0.011, 0.06]],
};
// Finer ones for the realistic look, as tall as the plain ones: turned wood with collars and rims.
const base = (r) => [[r - 0.001, 0], [r, 0.001], [r, 0.004], [r - 0.002, 0.0055], [r - 0.0035, 0.006], [r - 0.003, 0.0075], [r - 0.005, 0.009], [r - 0.0075, 0.0115]];
const collar = (r, y) => [[r - 0.0035, y - 0.0012], [r, y - 0.0004], [r, y + 0.0006], [r - 0.003, y + 0.0014]];
const TURNED = {
  p: [...base(0.019), [0.0075, 0.016], [0.006, 0.0215], ...collar(0.0105, 0.0235), [0.005, 0.0258], [0.0085, 0.0285], [0.0096, 0.0318], [0.0085, 0.0355], [0.005, 0.0388], [0, 0.04]],
  r: [...base(0.019), [0.0105, 0.018], [0.0095, 0.03], ...collar(0.0135, 0.0325), [0.0105, 0.0355], [0.0135, 0.0375], [0.014, 0.0385], [0.014, 0.0455], [0.0135, 0.046], [0.0095, 0.046], [0.0092, 0.0425], [0, 0.0425]],
  n: [...base(0.019), [0.0125, 0.0135], [0.0125, 0.0155], [0, 0.016]],
  b: [...base(0.019), [0.0085, 0.017], [0.0065, 0.031], ...collar(0.0115, 0.0345), [0.005, 0.0375], [0.0075, 0.0405], [0.009, 0.045], [0.0082, 0.05], [0.0045, 0.0555], [0.0022, 0.0575], [0.003, 0.0592], [0.0026, 0.0612], [0, 0.062]],
  q: [...base(0.02), [0.0095, 0.018], [0.0068, 0.038], [0.007, 0.042], ...collar(0.013, 0.0455), [0.0075, 0.0482], [0.0095, 0.053], [0.0135, 0.0595], [0.0125, 0.0605], [0.0095, 0.0592], [0.006, 0.062], [0.003, 0.0635], [0.0036, 0.0655], [0.003, 0.0685], [0, 0.0695]],
  k: [...base(0.021), [0.0105, 0.018], [0.0075, 0.041], [0.0078, 0.045], ...collar(0.0135, 0.0485), [0.008, 0.0512], [0.0095, 0.0555], [0.0125, 0.0605], [0.0115, 0.0618], [0.005, 0.0645], [0, 0.065]],
};
// a horse's head from the side, looking to +x
const HORSE = [[-0.0105, 0], [-0.0112, 0.008], [-0.0098, 0.017], [-0.006, 0.0245], [-0.0022, 0.0285], [-0.0012, 0.0325], [0.0012, 0.0292], [0.0052, 0.0262], [0.0098, 0.0205], [0.0135, 0.0165], [0.0142, 0.0138], [0.0125, 0.0118], [0.0098, 0.0122], [0.0072, 0.014], [0.0036, 0.0142], [0.0052, 0.0095], [0.0085, 0.0048], [0.0095, 0]];
const MATERIAL = {
  w: new THREE.MeshStandardMaterial({ color: '#efe3c4', roughness: 0.55 }),
  b: new THREE.MeshStandardMaterial({ color: '#2a2925', roughness: 0.45, metalness: 0.25 }),
};
let turnedWood = null; // { w, b } in the realistic look
const geometry = new Map();
const shape = (id, make) => { if (!geometry.has(id)) geometry.set(id, make()); return geometry.get(id); };

function model(p) {
  if (turnedWood) return turnedModel(p);
  const kind = p.toLowerCase(), colour = p === kind ? 'b' : 'w', m = MATERIAL[colour], g = new THREE.Group();
  const part = (geo, x, y, z, rx = 0, sy = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.scale.y = sy; o.castShadow = true; g.add(o); };
  const ball = (r) => shape(`ball${r}`, () => new THREE.SphereGeometry(r, 14, 10));
  const box = (w, h, d) => shape(`box${w}${h}${d}`, () => new THREE.BoxGeometry(w, h, d));
  part(shape(kind, () => new THREE.LatheGeometry(SHAPES[kind].map(([r, y]) => new THREE.Vector2(r, y)), 18)), 0, 0, 0);
  part(shape(`${kind}lid`, () => { const [r, y] = SHAPES[kind].at(-1); return new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2).translate(0, y, 0); }), 0, 0, 0);
  if (kind === 'p') part(ball(0.009), 0, 0.031, 0);
  if (kind === 'b') { part(ball(0.009), 0, 0.046, 0, 0, 1.35); part(ball(0.003), 0, 0.059, 0); }
  if (kind === 'q') part(ball(0.007), 0, 0.063, 0);
  if (kind === 'k') { part(box(0.004, 0.016, 0.004), 0, 0.068, 0); part(box(0.012, 0.004, 0.004), 0, 0.07, 0); }
  if (kind === 'n') { part(box(0.014, 0.03, 0.018), 0, 0.03, 0.002, -0.25); part(box(0.012, 0.012, 0.026), 0, 0.043, -0.006, 0.35); }
  if (colour === 'b') g.rotation.y = Math.PI; // knights look at the other side
  return g;
}

function turnedModel(p) {
  const kind = p.toLowerCase(), colour = p === kind ? 'b' : 'w', g = new THREE.Group();
  const part = (geo, x, y, z) => { const o = new THREE.Mesh(geo, turnedWood[colour]); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
  part(shape(`turned ${kind}`, () => turnedMetres(new THREE.LatheGeometry(TURNED[kind].map(([r, y]) => new THREE.Vector2(r, y)), 40), 0.09, 0.07)), 0, 0, 0);
  if (kind === 'r') for (let i = 0; i < 6; i++) { // battlements
    const a = (i * Math.PI) / 3;
    part(shape(`merlon${i}`, () => metres(new THREE.CylinderGeometry(0.0138, 0.0138, 0.0035, 8, 1, false, a, 0.68), 'y')), 0, 0.0472, 0);
  }
  if (kind === 'k') { part(shape('cross up', () => metres(new RoundedBoxGeometry(0.0036, 0.0135, 0.0032, 3, 0.0008), 'y')), 0, 0.071, 0); part(shape('cross', () => metres(new RoundedBoxGeometry(0.0105, 0.0036, 0.0032, 3, 0.0008))), 0, 0.0722, 0); }
  if (kind === 'n') part(shape('horse', () => {
    const outline = new THREE.Shape(new THREE.SplineCurve(HORSE.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(70));
    return metres(new THREE.ExtrudeGeometry(outline, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.0028, bevelSize: 0.0022, bevelOffset: -0.0022, bevelSegments: 5 }).translate(0, 0, -0.004).rotateY(Math.PI / 2 - 0.6), 'y');
  }), 0, 0.0145, 0); // turned a little, so its player sees a horse and not an edge
  if (colour === 'b') g.rotation.y = Math.PI;
  return g;
}

export function makePieces(stage) {
  if (stage.look) turnedWood = { w: stage.look.material('oak', '#ffffff', { color: new THREE.Color(2, 2.3, 2.7), tile: 0.5, roughness: 0.42, bump: 0.12 }), b: stage.look.material('walnut', '#a08c80', { tile: 0.4, roughness: 0.4, bump: 0.12 }) };
  const top = new THREE.Group(), men = new THREE.Group(), marks = new THREE.Group(), aside = new THREE.Group();
  top.add(marks, men, aside);
  stage.board.add(top);
  let flip = false, bySquare = new Map(), moving = [];

  const plate = (colour, opacity, size = SQUARE) => new THREE.Mesh(
    shape(`plate${size}`, () => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }),
  );
  const ringOf = (inner, outer, colour, opacity) => new THREE.Mesh(
    shape(`ring${inner}${outer}`, () => new THREE.RingGeometry(inner, outer, 28).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }),
  );
  const lay = (o, sq, lift) => { const { x, z } = centre(sq); o.position.set(x, lift, z); o.renderOrder = 1; marks.add(o); };

  function set(pos, flipped) {
    flip = flipped;
    top.rotation.y = flip ? Math.PI : 0;
    moving = [];
    men.clear();
    bySquare = new Map();
    pos.board.forEach((p, sq) => {
      if (!p) return;
      const o = model(p), { x, z } = centre(sq);
      o.position.set(x, 0, z);
      men.add(o);
      bySquare.set(sq, o);
    });
    stage.redraw();
  }

  return {
    set,
    // Slides the piece (a knight hops), the rook too when castling; what is taken shrinks away.
    move(before, m, after) {
      const go = (from, to, hop) => { const o = bySquare.get(from); if (o) moving.push({ o, from: centre(from), to: centre(to), hop, t: 0 }); };
      const gone = bySquare.get(m.ep ? m.to + (m.piece === 'P' ? -8 : 8) : m.to);
      if (m.captured && gone) moving.push({ o: gone, shrink: true, t: 0 });
      go(m.from, m.to, m.piece.toLowerCase() === 'n' ? HOP : 0.008);
      if (m.castle === 'K') go(m.from + 3, m.from + 1, HOP);
      if (m.castle === 'Q') go(m.from - 4, m.from - 1, HOP);
      moving.after = after;
      stage.redraw();
    },
    // true while something moves
    update(dt) {
      if (!moving.length) return false;
      let done = true;
      for (const a of moving) {
        a.t = Math.min(1, a.t + dt / SLIDE);
        const k = ease(a.t);
        if (a.shrink) { a.o.scale.setScalar(Math.max(0.001, 1 - k)); } else {
          a.o.position.set(a.from.x + (a.to.x - a.from.x) * k, a.hop * Math.sin(Math.PI * k), a.from.z + (a.to.z - a.from.z) * k);
        }
        if (a.t < 1) done = false;
      }
      if (done) set(moving.after, flip); // promotions and the taken ones fall into place
      stage.redraw();
      return !done;
    },
    // picked: a square or null; targets: [{ sq, capture }]; last: [from, to] or null; check: the king's square or null
    mark({ picked = null, targets = [], last = null, check = null, cursor = null }) {
      marks.clear();
      for (const sq of last ?? []) lay(plate('#e8c25a', 0.35), sq, 0.0006);
      if (check !== null) lay(plate('#d8392b', 0.55), check, 0.0008);
      if (picked !== null) lay(plate('#7fd06a', 0.45), picked, 0.001);
      for (const { sq, capture } of targets) lay(capture ? ringOf(0.022, 0.028, '#2f7a2a', 0.75) : new THREE.Mesh(shape('dot', () => new THREE.CircleGeometry(0.009, 20).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: '#2f7a2a', transparent: true, opacity: 0.7, depthWrite: false })), sq, 0.0012);
      if (cursor !== null) lay(ringOf(0.026, 0.03, '#fff8e2', 0.9), cursor, 0.0014);
      stage.redraw();
    },
    // the square under a place on the surface (stage.under), or null
    squareAt(p) {
      if (!p) return null;
      const x = flip ? -p.x : p.x, z = flip ? -p.z : p.z, f = Math.floor(x / SQUARE + 4), r = Math.floor(4 - z / SQUARE);
      return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : null;
    },
    screenOf(sq, lift = 0.05) { const { x, z } = centre(sq); return stage.onScreen(flip ? -x : x, flip ? -z : z, lift); },
    // what each player has taken, beside the board on the side of its colour
    taken(lists, white) {
      aside.clear();
      lists.forEach((list, player) => {
        const w = player === white, sign = w ? 1 : -1;
        list.forEach((kind, i) => {
          const o = model(w ? kind.toLowerCase() : kind.toUpperCase());
          o.scale.setScalar(0.8);
          o.position.set(sign * (0.3 + 0.045 * Math.floor(i / 8)), 0, sign * (0.21 - 0.05 * (i % 8)));
          aside.add(o);
        });
      });
      stage.redraw();
    },
  };
}
