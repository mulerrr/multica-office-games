import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START, fromFen, toFen, legalMoves, play, uci, fromUci, perft, key, outcome, san } from '../engine.js';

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

const line = (fen, moves) => {
  let p = fromFen(fen);
  const keys = [key(p)];
  for (const m of moves) { p = play(p, fromUci(p, m)); keys.push(key(p)); }
  return { p, keys };
};
test('checkmate', () => {
  const { p, keys } = line(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.deepEqual(outcome(p, keys), { winner: 'b', why: 'checkmate' });
});
test('stalemate', () => {
  const p = fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.deepEqual(outcome(p, [key(p)]), { winner: null, why: 'stalemate' });
});
test('threefold repetition', () => {
  const { p, keys } = line(START, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.equal(outcome(p, keys).why, 'repetition');
  assert.equal(outcome(p, keys.slice(0, 4).concat(keys.slice(-1))), null);
});
test('fifty moves', () => {
  const { p, keys } = line('8/8/8/4k3/8/8/4K3/4R3 w - - 99 80', ['e1a1']);
  assert.equal(outcome(p, keys).why, 'fifty');
});
test('not enough to mate', () => {
  for (const fen of ['8/8/8/4k3/8/8/4K3/8 w - - 0 1', '8/8/8/4k3/8/8/4K1B1/8 w - - 0 1', '8/8/8/4k3/8/8/4K1N1/8 w - - 0 1', '8/8/8/4k3/2b5/8/4K1B1/8 w - - 0 1']) {
    assert.equal(outcome(fromFen(fen), [key(fromFen(fen))])?.why, 'material', fen);
  }
  const bishops = fromFen('8/8/8/4k3/3b4/8/4K1B1/8 w - - 0 1');
  assert.equal(outcome(bishops, [key(bishops)]), null);
});
test('a double step without a capture does not change the key', () => {
  assert.equal(key(line(START, ['e2e4']).p).split(' ')[3], '-');
  const can = line('4k3/4p3/8/3P4/8/8/8/4K3 b - - 0 1', ['e7e5']).p;
  assert.equal(key(can).split(' ')[3], 'e6');
});
test('move names', () => {
  const p = fromFen(START);
  assert.equal(san(p, fromUci(p, 'g1f3')), 'Nf3');
  const mate = line(START, ['f2f3', 'e7e5', 'g2g4']).p;
  assert.equal(san(mate, fromUci(mate, 'd8h4')), 'Qh4#');
  const two = fromFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(san(two, fromUci(two, 'e1g1')), 'O-O');
  assert.equal(san(two, fromUci(two, 'a1d1')), 'Rd1');
  const rooks = fromFen('4k3/8/8/8/8/8/8/R4RK1 w - - 0 1');
  assert.equal(san(rooks, fromUci(rooks, 'a1d1')), 'Rad1');
  const stacked = fromFen('4k3/8/8/8/R7/8/8/R5K1 w - - 0 1');
  assert.equal(san(stacked, fromUci(stacked, 'a1a2')), 'R1a2');
  const up = fromFen('8/4P3/8/8/8/k7/8/4K3 w - - 0 1');
  assert.equal(san(up, fromUci(up, 'e7e8q')), 'e8=Q');
  const take = line(START, ['e2e4', 'd7d5']).p;
  assert.equal(san(take, fromUci(take, 'e4d5')), 'exd5');
});
