import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disc, edge, makeWorld, push, run, still } from '../discs.js';

const T = { r: 0.02, m: 5, slow: 1 };
const open = { bounce: 0.9, edges() {} };
const walled = { bounce: 0.9, edges(w, d) { edge(w, d, 'x', 0.3, 0.7); edge(w, d, 'z', 0.3, 0.7); } };
const energy = (w) => w.discs.reduce((s, d) => s + d.m * (d.vx ** 2 + d.vz ** 2), 0);

test('a disc stops where friction says: v² / 2a', () => {
  const w = makeWorld([disc(T, 0, 0, { id: 0 })]);
  push(w, w.discs[0], 1, 0, 1);
  run(w, open);
  assert.ok(Math.abs(w.discs[0].x - 0.5) < 0.005 && w.discs[0].z === 0, `${w.discs[0].x}`);
});

test('a full hit hands most of the speed on, straight ahead', () => {
  const w = makeWorld([disc(T, 0, 0, { id: 0 }), disc(T, 0.1, 0, { id: 1 })]);
  push(w, w.discs[0], 1, 0, 1);
  run(w, open);
  assert.ok(w.discs[1].x > 0.4 && Math.abs(w.discs[1].z) < 1e-9 && w.discs[0].x < 0.1);
});

test('energy never grows, discs stay apart and inside, and the same shot ends the same', () => {
  const play = (seed) => {
    const w = makeWorld(Array.from({ length: 12 }, (_, i) => disc(T, (i % 4) * 0.06 - 0.1, Math.floor(i / 4) * 0.06 - 0.1, { id: i })));
    push(w, w.discs[0], Math.cos(seed), Math.sin(seed), 4);
    let was = energy(w);
    run(w, walled, () => { const now = energy(w); assert.ok(now <= was + 1e-9); was = now; return false; });
    assert.ok(still(w));
    for (const a of w.discs) {
      assert.ok(Math.abs(a.x) <= 0.3001 && Math.abs(a.z) <= 0.3001);
      for (const b of w.discs) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.0375);
    }
    return w.discs.map((d) => [d.x, d.z]);
  };
  for (let s = 0; s < 8; s++) assert.deepEqual(play(s), play(s));
});
