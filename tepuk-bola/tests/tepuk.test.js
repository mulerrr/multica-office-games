import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL, HX, HZ, MAX_SPEED, scored, setUp, sideOf, tryTap } from '../pitch.js';
import { afterTap, newMatch } from '../rules.js';
import { choose } from '../opponent.js';

const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
// better spread than lcg: the aim error takes two numbers in a row
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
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
// positions met in a match between easy agents
function met(count) {
  const out = [];
  for (let s = 1; out.length < count; s++) {
    const random = rng(s);
    let world = setUp(s % 2), match = newMatch(s % 2);
    for (let n = 0; match.winner === null && out.length < count; n++) {
      if (n % 3 === 2) out.push({ world, match });
      world = tryTap(world, choose(world, match, 'easy', random));
      const goal = scored(world);
      match = afterTap(match, goal);
      if (goal !== null) world = setUp(match.turn);
    }
  }
  return out;
}
test('hard picks goals that its own wrong aim does not spoil', () => {
  let goals = 0, own = 0, taps = 0;
  for (const { world, match } of met(30)) {
    for (let s = 1; s <= 3; s++) {
      const goal = scored(tryTap(world, choose(world, match, 'hard', rng(s))));
      taps++;
      if (goal === match.turn) goals++; else if (goal !== null) own++;
    }
  }
  console.log(`hard scored with ${goals} of ${taps} taps, ${own} own goals`);
  assert.ok(goals >= taps * 0.5, `${goals} of ${taps}`);
  assert.ok(own <= taps * 0.05, `${own} own goals`);
});
test('the same seed gives the same tap, and it can be played', () => {
  for (const { world, match } of met(4)) {
    for (const level of ['easy', 'normal', 'hard']) {
      const tap = choose(world, match, level, rng(5));
      assert.deepEqual(tap, choose(world, match, level, rng(5)));
      assert.ok(sideOf(tap.id) === match.turn && Number.isFinite(tap.angle) && tap.speed >= 0.5 && tap.speed <= MAX_SPEED);
    }
  }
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
