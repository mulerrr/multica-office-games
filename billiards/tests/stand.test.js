import test from 'node:test';
import assert from 'node:assert/strict';
import { HX, HZ, R } from '../physics.js';
import { isClear, restFor, standFor, wayTo } from '../stand.js';

const shots = [];
for (let x = -HX + R; x <= HX; x += 0.2) for (let z = -HZ + R; z <= HZ; z += 0.15) for (let a = 0; a < 6.28; a += 0.3) shots.push([{ x, z }, Math.cos(a), Math.sin(a)]);

test('for any shot there is a place beside the table, behind the ball, with the cue in reach', () => {
  for (const [c, dx, dz] of shots) {
    const s = standFor(c, dx, dz), what = JSON.stringify([c, dx, dz, s]);
    assert.ok(isClear(s.x, s.z), what);
    assert.ok((s.x - c.x) * dx + (s.z - c.z) * dz < 0.1, what);
    assert.ok(s.reach < 0.95, what);
  }
});
test('nobody walks through the table', () => {
  for (const [c, dx, dz] of shots.filter((_, i) => i % 7 === 0)) {
    const s = standFor(c, dx, dz);
    for (const other of [restFor(s, c), standFor({ x: -c.x, z: c.z }, dz, dx)]) {
      let from = s;
      const way = wayTo(s, other);
      assert.ok(way.length <= 4);
      for (const p of way) {
        for (let t = 0; t <= 1; t += 0.02) assert.ok(isClear(from.x + (p.x - from.x) * t, from.z + (p.z - from.z) * t, 0.05), JSON.stringify([s, other, way]));
        from = p;
      }
      assert.deepEqual(from, { x: other.x, z: other.z });
    }
  }
});
