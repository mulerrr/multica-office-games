// The paper-football pitch. Sizes match tap_football_table in the office repo's
// blender/office_template.py. Side 0 has the goal at -x and plays towards +x.
import { copyWorld, disc, edge, makeWorld, push, run, STEP, step } from '../shared/discs.js';

export const HX = 0.5, HZ = 0.32; // half the pitch
export const GOAL = 0.1, DEEP = 0.06; // half a goal's width; its depth
export const CARD = { r: 0.03, m: 7, slow: 2.6 };
export const BALL = { r: 0.014, m: 2, slow: 0.42 };
export const MAX_SPEED = 2.5;
export const FIVE = 5;
// keeper, two at the back, two in front; for side 0
const PLACES = [[-0.45, 0], [-0.3, -0.14], [-0.3, 0.14], [-0.12, -0.1], [-0.14, 0.17]];
const POSTS = [-1, 1].flatMap((s) => [-1, 1].map((t) => ({ x: s * HX, z: t * GOAL })));

// the ball is 0, side 0 has 1-5, side 1 has 6-10
export const sideOf = (id) => (id === 0 ? null : id <= FIVE ? 0 : 1);
export const pitch = {
  bounce: 0.72,
  edges(world, d) {
    if (!(d.vx || d.vz)) return;
    if (d.id !== 0) { edge(world, d, 'x', HX - d.r, 0.35); edge(world, d, 'z', HZ - d.r, 0.35); return; }
    if (Math.abs(d.x) > HX && Math.abs(d.z) < GOAL) { // in a goal: the net takes the speed
      if (!world.events.some((e) => e.type === 'goal')) world.events.push({ type: 'goal', side: d.x > 0 ? 0 : 1, speed: Math.hypot(d.vx, d.vz) });
      const s = Math.sign(d.x);
      if (Math.abs(d.x) > HX + DEEP - d.r) { d.x = s * (HX + DEEP - d.r); d.vx *= -0.1; d.vz *= 0.3; }
      if (Math.abs(d.z) > GOAL - d.r) { d.z = Math.sign(d.z) * (GOAL - d.r); d.vz *= -0.2; }
      return;
    }
    if (Math.abs(d.x) > HX - d.r && Math.abs(d.z) < GOAL) { // between the posts
      for (const p of POSTS) {
        const x = d.x - p.x, z = d.z - p.z, far = Math.hypot(x, z);
        if (far >= d.r || !far) continue;
        const nx = x / far, nz = z / far, v = d.vx * nx + d.vz * nz;
        d.x = p.x + nx * d.r; d.z = p.z + nz * d.r;
        if (v < 0) { d.vx -= 1.75 * v * nx; d.vz -= 1.75 * v * nz; world.events.push({ type: 'post', speed: -v }); }
      }
      return;
    }
    edge(world, d, 'x', HX - d.r, 0.75);
    edge(world, d, 'z', HZ - d.r, 0.75);
  },
};
export const tick = (world) => step(world, pitch, STEP);

// Everyone in place. The side that starts has the ball a little on its half.
export function setUp(starts = 0) {
  const discs = [disc(BALL, starts === 0 ? -0.03 : 0.03, 0, { id: 0 })];
  for (const side of [0, 1]) for (const [x, z] of PLACES) discs.push(disc(CARD, side ? -x : x, side ? -z : z, { id: discs.length }));
  return makeWorld(discs);
}
export const ballOf = (world) => world.discs[0];
export const scored = (world) => world.events.find((e) => e.type === 'goal')?.side ?? null; // who gets the goal
export const tap = (world, { id, angle, speed }) => push(world, world.discs[id], Math.cos(angle), Math.sin(angle), speed);
export function tryTap(world, shot) {
  const w = copyWorld(world);
  tap(w, shot);
  return run(w, pitch, (o) => Math.abs(o.discs[0].x) > HX && scored(o) !== null);
}
