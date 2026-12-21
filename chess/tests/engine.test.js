import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START, fromFen, toFen, legalMoves, play, uci, fromUci, perft } from '../engine.js';

const PERFT = [
  [START, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
for (const [fen, counts] of PERFT) test(`perft ${fen}`, () => {
  counts.forEach((n, i) => assert.equal(perft(fromFen(fen), i + 1), n, `depth ${i + 1}`));
});
test('FEN round trip', () => { for (const [fen] of PERFT) assert.equal(toFen(fromFen(fen)), fen); });
test('no castling through an attacked square', () => {
  const ms = legalMoves(fromFen('5r2/8/8/8/8/8/8/R3K2R w KQ - 0 1')).map(uci);
  assert.ok(!ms.includes('e1g1'));
  assert.ok(ms.includes('e1c1'));
});
test('en passant only right after the double step', () => {
  let p = fromFen('4k3/4p3/8/3P4/8/8/8/4K3 b - - 0 1');
  p = play(p, fromUci(p, 'e7e5')); // white's d5 may take on e6 now, and only now
  assert.ok(fromUci(p, 'd5e6')?.ep);
  p = play(p, fromUci(p, 'e1e2'));
  p = play(p, fromUci(p, 'e8e7'));
  assert.equal(fromUci(p, 'd5e6'), null);
});
test('promotion gives four moves', () => {
  const ms = legalMoves(fromFen('8/4P3/8/8/8/k7/8/4K3 w - - 0 1')).filter((m) => m.from === 52 && m.to === 60);
  assert.deepEqual(ms.map((m) => m.promotion).sort(), ['b', 'n', 'q', 'r']);
});
