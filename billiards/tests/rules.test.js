import test from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, afterShot, targets } from '../rules.js';

const ALL = Array.from({ length: 16 }, (_, i) => i);
const shot = (first, pots = [], more) => ({ first, rail: true, pots: pots.map((p) => (Array.isArray(p) ? { ball: p[0], pocket: p[1] } : { ball: p, pocket: 0 })), ...more });
const open = { ...newMatch(0), breaking: false };
const solids = { ...open, kinds: ['solid', 'stripe'] };
const onEight = [0, 8, 9, 10];

test('the break: a pot goes again with the table still open, no pot passes the turn', () => {
  let m = afterShot(newMatch(0), ALL, shot(1, [3]));
  assert.deepEqual([m.turn, m.kinds, m.breaking, m.hand], [0, [null, null], false, false]);
  m = afterShot(newMatch(1), ALL, shot(1));
  assert.deepEqual([m.turn, m.breaking], [0, false]);
});
test('the 8 on the break is put back', () => {
  const m = afterShot(newMatch(0), ALL, shot(1, [8]));
  assert.deepEqual([m.winner, m.last.eight, m.turn], [null, 'respot', 0]);
});
test('the first pot after the break decides who plays what', () => {
  let m = afterShot(open, ALL, shot(11, [11, 2]));
  assert.deepEqual([m.kinds, m.turn, m.last.kind], [['stripe', 'solid'], 0, 'stripe']);
  m = afterShot({ ...open, turn: 1 }, ALL, shot(2, [2]));
  assert.deepEqual([m.kinds, m.turn], [['stripe', 'solid'], 1]);
});
test('a pot with a foul decides nothing', () => {
  const m = afterShot(open, ALL, shot(2, [2, 0]));
  assert.deepEqual([m.kinds, m.turn, m.hand, m.last.foul], [[null, null], 1, true, 'potted-cue']);
});
test('potting your own goes again; potting only theirs does not', () => {
  assert.equal(afterShot(solids, ALL, shot(2, [2])).turn, 0);
  const m = afterShot(solids, ALL, shot(2, [12]));
  assert.deepEqual([m.turn, m.hand], [1, false]);
});
test('fouls give the cue ball to the other player', () => {
  for (const [s, foul] of [[shot(null), 'nothing-hit'], [shot(12), 'wrong-ball'], [shot(8), 'wrong-ball'], [shot(2, [], { rail: false }), 'no-rail'], [shot(2, [0]), 'potted-cue']]) {
    const m = afterShot(solids, ALL, s);
    assert.deepEqual([m.last.foul, m.turn, m.hand], [foul, 1, true]);
  }
  assert.equal(afterShot(open, ALL, shot(8)).last.foul, 'wrong-ball');
  assert.equal(afterShot(solids, ALL, shot(2)).hand, false);
});
test('the 8 wins only after your own, without a foul, in the called pocket', () => {
  const end = (before, s, called) => { const m = afterShot(solids, before, s, called); return [m.winner, m.last.eight]; };
  assert.deepEqual(end(onEight, shot(8, [[8, 4]]), 4), [0, 'won']);
  assert.deepEqual(end(onEight, shot(8, [[8, 4]]), 3), [1, 'wrong-pocket']);
  assert.deepEqual(end(onEight, shot(8, [[8, 4], [0, 1]]), 4), [1, 'foul']);
  assert.deepEqual(end(ALL, shot(2, [[8, 4]]), null), [1, 'early']);
  assert.deepEqual(end([0, 2, 8, 9], shot(2, [2, [8, 4]]), null), [1, 'early']);
});
test('what may be hit first', () => {
  assert.equal(targets(open, ALL).length, 14);
  assert.deepEqual(targets(solids, [0, 2, 8, 9]), [2]);
  assert.deepEqual(targets(solids, onEight), [8]);
  assert.equal(afterShot(solids, onEight, shot(8)).last.foul, null);
});
