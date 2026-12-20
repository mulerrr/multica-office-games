import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../physics.js';
import { afterShot, cleared, newMatch } from '../rules.js';
import { choose, LEVELS } from '../opponent.js';

// the same numbers every time
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const onTable = (w) => w.balls.filter((b) => b.on).map((b) => b.n);
const tableOf = (balls) => P.makeWorld(Array.from({ length: 16 }, (_, n) => ({ ...P.makeBall(n, ...(balls[n] ?? [0, 0])), on: n in balls })));

function play(world, match, shot) {
  if (match.hand) { assert.ok(shot.spot && P.isFree(world, shot.spot.x, shot.spot.z), 'the cue ball is put in a free place'); Object.assign(world.balls[0], P.makeBall(0, shot.spot.x, shot.spot.z)); }
  else assert.equal(shot.spot, null);
  assert.equal(shot.called !== null, cleared(match, onTable(world)), 'a pocket is called for the 8 only');
  assert.ok(shot.speed > 0 && shot.speed <= P.MAX_SPEED * 1.1 && Number.isFinite(shot.angle));
  const before = onTable(world);
  P.strike(world, { ...shot, dx: Math.cos(shot.angle), dz: Math.sin(shot.angle) });
  while (!P.still(world)) P.step(world);
  const next = afterShot({ ...match, hand: false }, before, P.shotOf(world.events), shot.called);
  if (next.last.eight === 'respot') P.putOnSpot(world, 8);
  return next;
}
function match(levels, seed) {
  const random = dice(seed), world = P.makeWorld(P.rack(random)), count = { shots: 0, pots: [0, 0], turns: [0, 0], fouls: [0, 0] };
  let m = newMatch(seed % 2);
  while (m.winner === null && count.shots < 200) {
    const me = m.turn;
    m = play(world, m, choose(world, m, levels[me], random, Infinity));
    count.shots++; count.turns[me]++; count.pots[me] += m.last.again; count.fouls[me] += !!m.last.foul;
  }
  return { winner: m.winner, ...count };
}
function series(a, b, n) {
  const wins = [0, 0], sum = { a: [0, 0, 0], b: [0, 0, 0] };
  for (let i = 0; i < n; i++) {
    const r = match([a, b], i + 1);
    assert.notEqual(r.winner, null, `match ${i + 1} ends`);
    wins[r.winner]++;
    for (const [k, p] of [['a', 0], ['b', 1]]) { sum[k][0] += r.pots[p]; sum[k][1] += r.fouls[p]; sum[k][2] += r.turns[p]; }
  }
  const show = ([pots, fouls, turns]) => `pots ${Math.round((100 * pots) / turns)}% fouls ${Math.round((100 * fouls) / turns)}%`;
  console.log(`${a} ${wins[0]} (${show(sum.a)}) – ${b} ${wins[1]} (${show(sum.b)})`);
  return wins;
}

test('pots a straight ball, and the 8 in the pocket it calls', () => {
  const at = { 0: [0.3, 0], 2: [0.75, -0.25], 8: [-0.5, 0.2], 9: [-0.8, -0.3] };
  const solids = { ...newMatch(0), breaking: false, kinds: ['solid', 'stripe'] };
  const m = play(tableOf(at), solids, choose(tableOf(at), solids, 'hard', dice(1), Infinity));
  assert.deepEqual([m.turn, m.last.potted], [0, [2]]);
  const last = { 0: [0.3, 0], 8: [0.75, -0.25], 9: [-0.8, -0.3] };
  assert.equal(play(tableOf(last), solids, choose(tableOf(last), solids, 'hard', dice(2), Infinity)).winner, 0);
});
test('finds a legal shot when its ball is hidden', () => {
  const at = { 0: [0, 0], 2: [0.8, 0], 8: [-0.6, 0.3], 9: [0.12, 0], 10: [0.12, 0.06], 11: [0.12, -0.06] };
  const solids = { ...newMatch(0), breaking: false, kinds: ['solid', 'stripe'] };
  const m = play(tableOf(at), solids, choose(tableOf(at), solids, 'hard', dice(3), Infinity));
  assert.equal(m.last.foul, null);
});
test('out of time, it still answers', () => {
  for (const level of Object.keys(LEVELS)) {
    const at = { 2: [0.8, 0.1], 8: [-0.6, 0.3], 9: [0.12, 0] }, m = { ...newMatch(1), breaking: false, hand: true, kinds: ['stripe', 'solid'] };
    play(tableOf(at), m, choose(tableOf(at), m, level, dice(4), 0));
  }
});
test('whole matches end without a forbidden move; hard beats normal, normal beats easy', () => {
  const n = Number(process.env.MATCHES ?? 12);
  const [hard, normal] = series('hard', 'normal', n), [better, easy] = series('normal', 'easy', n);
  assert.ok(hard > normal, `hard ${hard}, normal ${normal}`);
  assert.ok(better > easy, `normal ${better}, easy ${easy}`);
});
