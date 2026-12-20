import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BALL, BAR, CARD, flight, getReady, GOAL, homeOf, HX, HZ, KINDS, nearest, newWorld, scored, sideOf, stand, still, tryKick } from '../pitch.js';
import { afterKick, newMatch, TAPS } from '../rules.js';
import { choose } from '../opponent.js';

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
// the ball at (x, z), and only these cards, the rest far off the pitch
const only = (x, z, cards = {}) => { const w = newWorld(); Object.assign(w.discs[0], { x, z }); for (const d of w.discs) if (d.id) Object.assign(d, cards[d.id] ?? { x: 9, z: 9 }); return w; };
const start = (starts = 0) => { const match = newMatch(starts); return { match, world: getReady(newWorld(), match) }; };
const after = (match, x, z) => { const w = getReady(newWorld(), match); Object.assign(w.discs[0], { x, z }); return afterKick(match, w); };

test('the ball goes where it is aimed, and the kicker stands behind it', () => {
  for (const angle of [0, 1, 2.5, -2]) {
    const w = only(0, 0), to = tryKick(w, { id: 3, angle, power: 0.3, kind: 'ground' }).discs[0];
    near(Math.atan2(to.z, to.x), angle, 0.001);
    stand(w, 3, angle);
    near(Math.atan2(-w.discs[3].z, -w.discs[3].x), angle);
  }
});
test('a longer pull kicks farther, for every kind', () => {
  for (const kind of Object.keys(KINDS)) {
    const far = [0.1, 0.3, 0.5].map((power) => { const { x, z } = tryKick(only(-0.4, 0.2), { id: 3, angle: 0, power, kind }).discs[0]; return Math.hypot(x + 0.4, z - 0.2); });
    assert.ok(far[0] < far[1] && far[1] < far[2], `${kind}: ${far}`);
  }
});
test('a card stops a ground kick; a chip and a lob fly over it', () => {
  const w = only(-0.3, 0.2, { 8: { x: -0.12, z: 0.2 } }), end = (kind) => tryKick(w, { id: 3, angle: 0, power: 0.8, kind });
  assert.ok(end('ground').discs[0].x < -0.12);
  for (const kind of ['chip', 'lob']) {
    const { discs: [ball], events } = end(kind);
    assert.ok(ball.x > 0 && !events.some((e) => e.type === 'card'), kind);
  }
});
test('a lob goes higher and lands nearer than a chip', () => {
  const [chip, lob] = ['chip', 'lob'].map((kind) => flight(only(-0.4, 0.2), { id: 3, angle: 0, power: 0.9, kind }));
  const top = ({ points }) => Math.max(...points.map((p) => p[1]));
  assert.ok(top(lob) > top(chip) && top(chip) > CARD.high && lob.land.x < chip.land.x);
});
test('a curve bends towards the goal from both sides, for both teams', () => {
  for (const id of [3, 8]) for (const z of [-0.2, 0.2]) {
    const s = id === 3 ? 1 : -1, end = tryKick(only(-0.1 * s, z), { id, angle: s > 0 ? 0 : Math.PI, power: 0.5, kind: 'curve' }).discs[0];
    assert.ok(Math.abs(end.z) < Math.abs(z) - 0.02, `${id} from ${z} to ${end.z}`);
  }
});
test('under the bar is a goal; over it, on it and beside it are not', () => {
  const shoot = (z, power, kind, x = 0.2) => tryKick(only(x, z), { id: 3, angle: 0, power, kind });
  assert.equal(scored(shoot(0, 0.8, 'ground')), 0);
  assert.equal(scored(shoot(0.2, 0.8, 'ground')), null);
  const over = shoot(0, 1, 'lob', 0.35);
  assert.ok(over.events.some((e) => e.type === 'edge' || e.type === 'post') && over.events.findIndex((e) => e.type === 'goal') !== 1);
  assert.equal(scored(tryKick(only(-0.2, 0), { id: 8, angle: Math.PI, power: 0.8, kind: 'ground' })), 1);
});
test('the line shown is the way the ball goes, and ends where it lands', () => {
  const { world, match } = start(), shot = { id: match.kicker, angle: 0.6, power: 0.7, kind: 'chip' };
  const { points, land } = flight(world, shot), real = tryKick(world, shot).events.find((e) => e.type === 'land');
  near(land.x, real.x); near(land.z, real.z);
  assert.ok(points.length > 20 && points.every((p) => p[1] >= 0));
});
test('a keeper goes after the ball, but only the one it comes to', () => {
  const w = only(0.1, 0, { 1: homeOf(1), 6: homeOf(6) }), end = tryKick(w, { id: 3, angle: 0.22, power: 0.36, kind: 'ground' }); // soft, so it does not come back
  assert.ok(end.discs[6].z > 0.02);
  assert.equal(end.discs[1].z, w.discs[1].z);
});
test('nothing leaves the pitch, every kick ends, and the same kick ends the same', () => {
  const random = rng(4), { world, match } = start(), kinds = Object.keys(KINDS);
  for (let i = 0; i < 400; i++) {
    const from = { ...world, discs: world.discs.map((d) => ({ ...d })) };
    Object.assign(from.discs[0], { x: (random() - 0.5) * 0.9, z: (random() - 0.5) * 0.55 });
    getReady(from, match);
    const shot = { id: match.kicker, angle: random() * 7, power: random(), kind: kinds[i % 4] }, end = tryKick(from, shot), [ball] = end.discs;
    assert.ok(still(end) || scored(end) !== null, JSON.stringify(shot));
    assert.ok(Math.abs(ball.z) <= HZ - BALL.r + 1e-9 && (Math.abs(ball.x) <= HX - BALL.r + 1e-9 || Math.abs(ball.z) < GOAL), `${ball.x}, ${ball.z}`);
    if (scored(end) !== null) assert.ok(ball.y + 2 * ball.r <= BAR + 1e-9);
    assert.deepEqual(end.discs, tryKick(from, shot).discs);
  }
});
test('before a kick: room behind the ball, nobody on top of it or of each other; twice changes nothing', () => {
  const random = rng(9);
  for (let i = 0; i < 300; i++) {
    const turn = i % 2, w = newWorld();
    Object.assign(w.discs[0], { x: (random() - 0.5) * 0.97, z: (random() - 0.5) * 0.6 });
    const match = { ...newMatch(turn), ...(i % 3 ? {} : { held: { [3 + turn * 5]: [(random() - 0.5) * 0.8, (random() - 0.5) * 0.5] } }) };
    match.kicker = 1 + turn * 5 + (i % 5);
    getReady(w, match);
    const [ball, ...cards] = w.discs;
    for (const d of cards) {
      assert.ok(Math.abs(d.x) <= HX && Math.abs(d.z) <= HZ, `${d.id} at ${d.x}, ${d.z}`);
      if (d.id !== match.kicker) assert.ok(Math.hypot(d.x - ball.x, d.z - ball.z) > 0.07, `${d.id} is on the ball`);
    }
    const once = w.discs.map((d) => ({ ...d }));
    getReady(w, match);
    w.discs.forEach((d, n) => { near(d.x, once[n].x); near(d.z, once[n].z); });
  }
});
test('nobody stands in the kicker', () => {
  for (let x = -0.4; x <= 0.4; x += 0.05) for (let z = -0.24; z <= 0.24; z += 0.04) for (const turn of [0, 1]) {
    const w = newWorld(); Object.assign(w.discs[0], { x, z });
    const match = { ...newMatch(turn), kicker: nearest({ x, z }, {}, turn) }, me = getReady(w, match).discs[match.kicker];
    for (const d of w.discs) if (d.id && d !== me) assert.ok(Math.hypot(d.x - me.x, d.z - me.z) > 0.045, `${d.id} in ${me.id}, ball ${x.toFixed(2)}, ${z.toFixed(2)}`);
  }
});
test('the nearest card kicks next, whoever it belongs to', () => {
  const m = newMatch(0);
  assert.deepEqual([m.turn, m.kicker], [0, 5]);
  const pass = after(m, homeOf(3).x + 0.02, homeOf(3).z);
  assert.deepEqual([pass.turn, pass.kicker, pass.row, pass.last.pass], [0, 3, 1, true]);
  const lost = after(m, homeOf(7).x, homeOf(7).z);
  assert.deepEqual([lost.turn, lost.kicker, lost.row], [1, 7, 0]);
});
test('after three kicks in a row the other side has the ball', () => {
  let m = newMatch(0);
  for (let i = 0; i < TAPS; i++) { assert.equal(m.turn, 0); m = after(m, homeOf(3).x, homeOf(3).z); }
  assert.deepEqual([m.turn, m.row, m.last.limit], [1, 0, true]);
  assert.equal(sideOf(m.kicker), 1);
});
test('an attacker stays forward until the ball is lost', () => {
  const m = { ...newMatch(0), kicker: 3 }, w = getReady(Object.assign(newWorld(), {}), m);
  Object.assign(w.discs[0], { x: 0.3, z: -0.2 }); stand(w, 3, 0);
  w.discs[0].x = homeOf(5).x; w.discs[0].z = homeOf(5).z;
  const next = afterKick(m, w);
  assert.equal(next.kicker, 5);
  near(getReady(w, next).discs[3].x, 0.258, 0.02);
  assert.deepEqual(after(next, homeOf(7).x, homeOf(7).z).held, {});
});
test('goals, own goals and the end', () => {
  const goal = (m, side) => afterKick(m, { ...newWorld(), events: [{ type: 'goal', side }] });
  const one = goal(newMatch(0), 0), own = goal(newMatch(0), 1);
  assert.deepEqual([one.score, one.turn, one.kicker, one.last.own, one.row], [[1, 0], 1, 10, false, 0]);
  assert.deepEqual([own.score, own.turn, own.last.own], [[0, 1], 0, true]);
  assert.equal(goal(goal(one, 0), 0).winner, 0);
});

function playOut(levels, seed, each) {
  const random = rng(seed);
  let match = newMatch(seed % 2), world = getReady(newWorld(), match), kicks = 0;
  while (match.winner === null && kicks < 300) {
    each?.(world, match);
    const end = tryKick(world, choose(world, match, levels[match.turn], random));
    match = afterKick(match, end); kicks++;
    world = getReady(match.last.goal === null ? end : newWorld(), match);
  }
  return { match, kicks };
}
test('the same seed gives the same kick, and it can be played', () => {
  let n = 0;
  playOut(['easy', 'easy'], 3, (world, match) => {
    if (n++ > 4) return;
    for (const level of ['easy', 'normal', 'hard']) {
      const shot = choose(world, match, level, rng(5));
      assert.deepEqual(shot, choose(world, match, level, rng(5)));
      assert.ok(shot.id === match.kicker && Number.isFinite(shot.angle) && shot.power > 0 && shot.power <= 1 && KINDS[shot.kind]);
    }
  });
});
test('matches end, and the better opponent wins most', () => {
  for (const [good, bad] of [['normal', 'easy'], ['hard', 'normal']]) {
    const games = Array.from({ length: 12 }, (_, s) => { const side = (s >> 1) % 2, { match, kicks } = playOut(side ? [bad, good] : [good, bad], s + 1); return { won: match.winner === side, over: match.winner !== null, kicks }; });
    const wins = games.filter((g) => g.won).length;
    console.log(`${good} beat ${bad} ${wins} of ${games.length}; kicks ${games.map((g) => g.kicks)}`);
    assert.ok(games.every((g) => g.over) && wins >= 8, `${good}: ${wins}`);
  }
});
