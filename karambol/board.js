// The karambol board. The frame, the size and the pockets match carrom_table in the office repo's
// blender/office_template.py. Player 0 sits at +z, player 1 at -z.
import { copyWorld, disc, edge, freeNear, isFree, makeWorld, push, run, STEP, step } from '../shared/discs.js';

export const HALF = 0.37; // from the middle to the frame
export const PIECE = { r: 0.0159, m: 5.3, slow: 1.1 };
export const STRIKER = { r: 0.0206, m: 15, slow: 1.0 };
export const POCKET = 0.026, AT = HALF - POCKET; // radius; distance of its middle from both centre lines
export const POCKETS = [[-AT, -AT], [AT, -AT], [AT, AT], [-AT, AT]].map(([x, z]) => ({ x, z }));
export const BASE = 0.2526, BASE_X = 0.22; // the base line, and how far along it the striker may go
export const MAX_SPEED = 4.2;
const PULL = 0.021; // a disc whose middle comes this near to a pocket's tips in

// white 1-9, black 10-18, the queen 19, the striker 0
export const QUEEN = 19;
export const kindOf = (id) => (id === 0 ? 'striker' : id === QUEEN ? 'queen' : id < 10 ? 'white' : 'black');

export const board = {
  bounce: 0.9,
  edges(world, d) {
    if (!(d.vx || d.vz)) return;
    for (const p of POCKETS) {
      if (Math.hypot(d.x - p.x, d.z - p.z) > PULL) continue;
      world.events.push({ type: 'pot', id: d.id, pocket: p, x: d.x, z: d.z, speed: Math.hypot(d.vx, d.vz) });
      d.on = false; d.vx = d.vz = 0;
      return;
    }
    edge(world, d, 'x', HALF - d.r, 0.72);
    edge(world, d, 'z', HALF - d.r, 0.72);
  },
};
export const tick = (world) => step(world, board, STEP);

export const baseOf = (player) => (player === 0 ? BASE : -BASE);
// The queen in the middle, six around her, twelve around those.
export function setUp() {
  const discs = [disc(STRIKER, 0, BASE, { id: 0 }), disc(PIECE, 0, 0, { id: QUEEN })], gap = 2 * PIECE.r + 0.0004;
  let white = 1, black = 10;
  const put = (x, z, isWhite) => discs.push(disc(PIECE, x, z, { id: isWhite ? white++ : black++ }));
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; put(gap * Math.sin(a), gap * Math.cos(a), i % 2 === 0); }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6, far = gap * (i % 2 ? Math.sqrt(3) : 2);
    put(far * Math.sin(a), far * Math.cos(a), i % 2 === 0);
  }
  return makeWorld(discs);
}
export const striker = (world) => world.discs[0];
export const canStand = (world, player, x) => Math.abs(x) <= BASE_X + 1e-9 && isFree(world, x, baseOf(player), STRIKER.r, world.discs[0]);
// The allowed place on the base line nearest to x.
export function standNear(world, player, x) {
  const want = Math.max(-BASE_X, Math.min(BASE_X, x));
  for (let d = 0; d <= 2 * BASE_X; d += 0.001) for (const s of [1, -1]) if (canStand(world, player, want + s * d)) return want + s * d;
  return want;
}
export function putStriker(world, player, x) {
  Object.assign(world.discs[0], { x, z: baseOf(player), vx: 0, vz: 0, on: true });
}
// Aims point away from the player: 0 is straight ahead, at most this far to a side.
export const WIDEST = 1.35;
export const forward = (player, angle) => {
  const a = Math.max(-WIDEST, Math.min(WIDEST, angle));
  return player === 0 ? [Math.sin(a), -Math.cos(a)] : [-Math.sin(a), Math.cos(a)];
};
export const pottedIn = (events) => events.filter((e) => e.type === 'pot').map((e) => e.id);
export function tryShot(world, player, { x, angle, speed }) {
  const w = copyWorld(world);
  putStriker(w, player, x);
  push(w, w.discs[0], ...forward(player, angle), speed);
  return run(w, board);
}
// Pieces that go back to the middle: the kinds, as rules.js names them.
export function putBack(world, kinds) {
  for (const kind of kinds) {
    const d = world.discs.find((o) => !o.on && kindOf(o.id) === kind);
    if (d) Object.assign(d, freeNear(world, 0, 0, PIECE.r, d), { on: true, vx: 0, vz: 0 });
  }
}
