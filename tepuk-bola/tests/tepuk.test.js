import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL, HX, HZ, scored, setUp, tryTap } from '../pitch.js';
import { afterTap, newMatch } from '../rules.js';
import { choose } from '../opponent.js';

const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
// only the ball and one card
const alone = (ball, card) => { const w = setUp(); w.discs.forEach((d, i) => { if (i > 1) d.on = false; }); Object.assign(w.discs[0], ball); Object.assign(w.discs[1], card); return w; };

test('a straight tap scores; beside the goal the ball comes back', () => {
  assert.equal(scored(tryTap(alone({ x: 0.2, z: 0 }, { x: 0, z: 0 }), { id: 1, angle: 0, speed: 2 })), 0);
  const wide = tryTap(alone({ x: 0.2, z: 0.2 }, { x: 0, z: 0.2 }), { id: 1, angle: 0, speed: 2 });
  assert.equal(scored(wide), null);
  assert.ok(wide.discs[0].x < HX);
});
test('cards never enter a goal, and nothing leaves the pitch', () => {
  const random = lcg(4);
  for (let i = 0; i < 300; i++) {
    const after = tryTap(setUp(i % 2), { id: 1 + Math.floor(random() * 10), angle: random() * 7, speed: 2.5 });
    for (const d of after.discs) {
      assert.ok(Math.abs(d.z) <= HZ - d.r + 1e-9);
      if (d.id || Math.abs(d.z) >= GOAL) assert.ok(Math.abs(d.x) <= HX - d.r + 1e-9, `${d.id} at ${d.x}, ${d.z}`);
    }
  }
});
test('a ball in a corner can still be played', () => {
  const w = alone({ x: HX - 0.014, z: HZ - 0.014 }, { x: 0.3, z: 0.2 });
  const { discs: [ball] } = tryTap(w, { id: 1, angle: Math.atan2(0.106, 0.186), speed: 2 });
  assert.ok(Math.hypot(ball.x - w.discs[0].x, ball.z - w.discs[0].z) > 0.05);
});
test('turns, goals, own goals and the end', () => {
  const m = newMatch(0);
  assert.equal(afterTap(m, null).turn, 1);
  const goal = afterTap(m, 0);
  assert.deepEqual([goal.score, goal.turn, goal.last.own], [[1, 0], 1, false]);
  const own = afterTap(m, 1);
  assert.deepEqual([own.score, own.turn, own.last.own], [[0, 1], 0, true]);
  assert.equal(afterTap({ ...m, score: [2, 2] }, 0).winner, 0);
});
test('matches end, and the better opponent wins most', () => {
  let wins = 0; const lengths = [];
  for (let s = 0; s < 8; s++) {
    const random = lcg(s + 1), good = s % 2, levels = good ? ['easy', 'normal'] : ['normal', 'easy'];
    let world = setUp(s % 2), match = newMatch(s % 2), taps = 0;
    while (match.winner === null && taps < 400) {
      world = tryTap(world, choose(world, match, levels[match.turn], random)); taps++;
      const goal = scored(world);
      match = afterTap(match, goal);
      if (goal !== null) world = setUp(match.turn);
    }
    assert.notEqual(match.winner, null);
    lengths.push(taps);
    if (match.winner === good) wins++;
  }
  console.log(`normal won ${wins} of 8; taps ${lengths}`);
  assert.ok(wins >= 6, `${wins} of 8`);
});
