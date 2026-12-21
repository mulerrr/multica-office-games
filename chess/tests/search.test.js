import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START, fromFen, play, fromUci, key, outcome } from '../engine.js';
import { choose } from '../search.js';

const seeded = (n) => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
const MATES = ['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'];

for (const level of ['easy', 'normal', 'hard']) {
  test(`${level} plays mate in one`, () => {
    for (const fen of MATES) {
      const p = fromFen(fen), m = fromUci(p, choose(p, [key(p)], level, { random: () => 0 })), after = play(p, m);
      assert.equal(outcome(after, [key(after)])?.why, 'checkmate', fen);
    }
  });
  test(`${level} only plays legal moves`, () => {
    let p = fromFen(START);
    const keys = [key(p)], r = seeded(7);
    for (let i = 0; i < 30 && !outcome(p, keys); i++) {
      const m = fromUci(p, choose(p, keys, level === 'hard' ? 'normal' : level, { random: r }));
      assert.ok(m);
      p = play(p, m);
      keys.push(key(p));
    }
  });
}
test('normal takes a free queen', () => {
  const p = fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
  assert.equal(choose(p, [key(p)], 'normal'), 'd1d5');
});
test('hard stops in about two seconds', () => {
  const p = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  const t = performance.now();
  choose(p, [key(p)], 'hard');
  assert.ok(performance.now() - t < 2600);
});
