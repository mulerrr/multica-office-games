import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFree } from '../../shared/discs.js';
import { BASE, HALF, kindOf, pottedIn, putBack, setUp, standNear, striker, tryShot } from '../board.js';
import { afterShot, newMatch } from '../rules.js';
import { choose } from '../opponent.js';

const at = (more) => ({ ...newMatch(0), ...more });
test('own piece: go again; nothing: the other plays', () => {
  const { match, back } = afterShot(at(), ['white']);
  assert.deepEqual([match.turn, match.in, back], [0, [1, 0], []]);
  assert.equal(afterShot(at(), []).match.turn, 1);
});
test("the other's piece counts for them and ends the turn, unless your own went in too", () => {
  const one = afterShot(at(), ['black']).match;
  assert.deepEqual([one.turn, one.in], [1, [0, 1]]);
  assert.equal(afterShot(at(), ['black', 'white']).match.turn, 0);
});
test('striker in: potted ones and one more come back, turn over', () => {
  const { match, back } = afterShot(at({ in: [3, 0] }), ['white', 'striker']);
  assert.deepEqual([match.turn, match.in, back, match.last.foul], [1, [2, 0], ['white', 'white'], true]);
  assert.deepEqual(afterShot(at(), ['striker']).back, []);
});
test('queen: needs one of yours in first, then a cover now or next shot', () => {
  const early = afterShot(at(), ['queen']);
  assert.deepEqual([early.match.queen, early.back, early.match.turn], ['board', ['queen'], 1]);
  const potted = afterShot(at({ in: [1, 0] }), ['queen']).match;
  assert.deepEqual([potted.queen, potted.turn], ['waiting', 0]);
  assert.equal(afterShot(potted, ['white']).match.queen, 0);
  const missed = afterShot(potted, []);
  assert.deepEqual([missed.match.queen, missed.back, missed.match.turn], ['board', ['queen'], 1]);
  assert.equal(afterShot(at({ in: [1, 0] }), ['queen', 'white']).match.queen, 0);
  const foul = afterShot(potted, ['striker']);
  assert.deepEqual([foul.match.queen, foul.back.sort()], ['board', ['queen', 'white']]);
});
test('the last piece wins with the queen covered by anyone, and comes back without', () => {
  assert.equal(afterShot(at({ in: [8, 4], queen: 1 }), ['white']).match.winner, 0);
  const early = afterShot(at({ in: [8, 4] }), ['white']);
  assert.deepEqual([early.match.winner, early.match.in, early.back, early.match.turn], [null, [8, 4], ['white'], 1]);
  assert.equal(afterShot(at({ in: [8, 4], queen: 'waiting' }), ['white']).match.winner, 0);
  assert.equal(afterShot(at({ in: [8, 4] }), ['queen', 'white']).match.winner, 0);
});
test("potting the other's last piece: they win, or it comes back while the queen is open", () => {
  assert.equal(afterShot(at({ in: [4, 8], queen: 0 }), ['black']).match.winner, 1);
  const open = afterShot(at({ in: [4, 8] }), ['black']);
  assert.deepEqual([open.match.winner, open.match.in, open.back], [null, [4, 8], ['black']]);
});
test('who breaks plays white', () => { assert.deepEqual(newMatch(1).colours, ['black', 'white']); });

test('the rack starts apart, and the striker never stands on a piece', () => {
  const w = setUp();
  assert.equal(w.discs.length, 20);
  for (const d of w.discs) assert.ok(isFree(w, d.x, d.z, d.r, d), `${d.id}`);
  assert.ok(Math.abs(standNear(w, 0, 0.05) - 0.05) < 1e-9);
  Object.assign(w.discs[3], { x: 0.05, z: BASE });
  assert.ok(Math.abs(standNear(w, 0, 0.05) - 0.05) > 0.03);
});

const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function play(levels, seed) {
  const random = lcg(seed);
  let world = setUp(), match = newMatch(seed % 2), shots = 0;
  while (match.winner === null && shots < 300) {
    world = tryShot(world, match.turn, choose(world, match, levels[match.turn], random)); shots++;
    striker(world).on = false;
    const after = afterShot(match, pottedIn(world.events).map(kindOf));
    match = after.match;
    putBack(world, after.back);
    const on = (k) => world.discs.filter((d) => d.on && kindOf(d.id) === k).length;
    for (const p of [0, 1]) assert.equal(on(match.colours[p]) + match.in[p], 9);
    assert.equal(on('queen'), match.queen === 'board' ? 1 : 0);
    for (const d of world.discs) if (d.on) assert.ok(Math.abs(d.x) < HALF && Math.abs(d.z) < HALF);
  }
  return { winner: match.winner, shots };
}
test('matches end, pieces never get lost, and normal beats easy', () => {
  let wins = 0; const n = 8, lengths = [];
  for (let s = 1; s <= n; s++) {
    const good = s % 4 < 2 ? 0 : 1, { winner, shots } = play(good === 0 ? ['normal', 'easy'] : ['easy', 'normal'], s);
    assert.notEqual(winner, null, `no end after ${shots} shots`);
    lengths.push(shots);
    if (winner === good) wins++;
  }
  console.log(`normal won ${wins} of ${n}; shots ${lengths}`);
  assert.ok(wins >= 6, `${wins} of ${n}`);
});
