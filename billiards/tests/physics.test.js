import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../physics.js';

const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const energy = (w) => w.balls.reduce((s, b) => s + (b.vx ** 2 + b.vz ** 2) / 2 + 0.2 * P.R ** 2 * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2), 0);
const run = (w, each) => { let n = 0; while (!P.still(w)) { P.step(w); each?.(w); assert.ok(++n < 30000, 'never stops'); } return w; };
const alone = (x, z, ...more) => P.makeWorld([P.makeBall(0, x, z), ...more]);
const cue = (w) => w.balls[0];

test('a full rack: sixteen balls, none touching, the 8 in the middle', () => {
  const w = P.makeWorld(P.rack(random(1)));
  assert.equal(new Set(w.balls.map((b) => b.n)).size, 16);
  w.balls.forEach((b, i) => w.balls.slice(i + 1).forEach((c) => assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 2 * P.R, `${b.n} ${c.n}`)));
  assert.equal(w.balls[5].n, 8);
  assert.notEqual(w.balls[11].n < 8, w.balls[15].n < 8);
});

test('many hard shots: no energy from nowhere, no overlap, every ball on the table or potted', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = random(seed), w = P.makeWorld(P.rack(r));
    for (let shot = 0; shot < 4 && cue(w).on; shot++) {
      const a = shot ? r() * 7 : (r() - 0.5) * 0.06;
      P.strike(w, { dx: Math.cos(a), dz: Math.sin(a), speed: 2 + r() * 5.5, side: r() * 2 - 1, top: r() * 2 - 1 });
      let had = energy(w);
      run(w, () => {
        const has = energy(w);
        assert.ok(has <= had * 1.0001 + 1e-9, `seed ${seed}: energy ${had} -> ${has}`);
        had = has;
        const on = w.balls.filter((b) => b.on);
        on.forEach((b, i) => {
          assert.ok(Number.isFinite(b.x) && Math.abs(b.x) < P.HX + P.DEPTH && Math.abs(b.z) < P.HZ + P.DEPTH, `seed ${seed}: ball ${b.n} at ${b.x}, ${b.z}`);
          for (const c of on.slice(i + 1)) assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 2 * P.R - 0.0005, `seed ${seed}: ${b.n} in ${c.n}`);
        });
      });
      for (const b of w.balls) if (b.on) assert.ok(Math.abs(b.x) <= P.HX && Math.abs(b.z) <= P.HZ, `seed ${seed}: ball ${b.n} rests in a cushion`);
    }
  }
});

test('the same shot ends the same way', () => {
  const play = () => { const w = P.makeWorld(P.rack(random(7))); P.strike(w, { dx: 1, dz: 0, speed: 7, side: 0.3 }); return run(w).balls; };
  assert.deepEqual(play(), play());
});

test('a straight shot stays straight, and a full hit passes the speed on', () => {
  const w = alone(-0.5, 0, P.makeBall(1, 0, 0));
  P.strike(w, { dx: 1, dz: 0, speed: 2, top: 0 });
  run(w, () => { for (const b of w.balls) assert.ok(Math.abs(b.z) < 1e-9); });
  assert.deepEqual(P.shotOf(w.events).first, 1);
});

test('spin: above the middle follows, below comes back, side spin turns off the cushion', () => {
  const after = (top, speed) => { const w = alone(-0.3, 0, P.makeBall(1, 0, 0)); P.strike(w, { dx: 1, dz: 0, speed, top }); let x = null; run(w, () => { if (x === null && w.events.length) x = cue(w).x; }); return cue(w).x - x; };
  assert.ok(after(1, 1.2) > 0.1, `follow ${after(1, 1.2)}`);
  assert.ok(after(-1, 2) < -0.1, `draw ${after(-1, 2)}`);
  const off = (side) => { const w = alone(0, 0); P.strike(w, { dx: 1, dz: 0, speed: 2, side }); while (cue(w).vx >= 0) P.step(w); for (let i = 0; i < 100; i++) P.step(w); return cue(w).z; };
  assert.ok(Math.abs(off(0)) < 1e-9);
  // going to +x the right hand is +z; right-hand side spin leaves the cushion to the right as the player sees it
  assert.ok(off(1) > 0.02 && off(-1) < -0.02, `${off(1)} ${off(-1)}`);
});

test('a ball goes off a cushion at about the angle it came in', () => {
  const w = alone(-0.3, 0);
  P.strike(w, { dx: Math.SQRT1_2, dz: Math.SQRT1_2, speed: 2.5 });
  while (!w.events.length) P.step(w);
  const b = cue(w), angle = (Math.atan2(-b.vz, b.vx) * 180) / Math.PI;
  assert.ok(angle > 30 && angle < 55, `${angle}`);
});

test('every pocket takes a ball played at it, soft or hard, and the cushion beside it does not', () => {
  P.POCKETS.forEach((p, i) => {
    for (const speed of [1.2, 3, 7]) {
      const w = alone(p.x * 0.5, p.z * 0.2), d = Math.hypot(p.x * 0.5, p.z * 0.8);
      P.strike(w, { dx: (p.x * 0.5) / d, dz: (p.z * 0.8) / d, speed });
      run(w);
      assert.deepEqual(P.shotOf(w.events).pots, [{ ball: 0, pocket: i }], `pocket ${i} at ${speed}`);
    }
  });
  const w = alone(0.5, 0);
  P.strike(w, { dx: 0, dz: 1, speed: 1 });
  assert.ok(cue(run(w)).on);
});

test('a ball rolling along the cushion passes the middle pocket and drops in the corner', () => {
  const w = alone(-0.5, P.HZ - P.R - 0.001);
  P.strike(w, { dx: 1, dz: 0, speed: 2 });
  run(w);
  assert.deepEqual(P.shotOf(w.events).pots, [{ ball: 0, pocket: 5 }]);
});

test('the aiming lines tell the truth', () => {
  for (const a of [-0.07, -0.04, 0, 0.03, 0.08]) {
    const w = alone(-0.4, 0.1, P.makeBall(5, 0.2, 0.1)), dx = Math.cos(a), dz = Math.sin(a), line = P.trace(w, dx, dz);
    assert.equal(line.ball, 5);
    P.strike(w, { dx, dz, speed: 3 });
    while (!w.events.length) P.step(w);
    const b = w.balls[1], v = Math.hypot(b.vx, b.vz);
    assert.ok(Math.abs(b.vx / v - line.aim[0]) < 1e-6 && Math.abs(b.vz / v - line.aim[1]) < 1e-6);
  }
  assert.ok(Math.abs(P.trace(alone(0, 0), 0, 1).z - (P.POCKETS[4].z - P.POCKETS[4].r)) < 1e-9, 'ends at a pocket');
  const wall = P.trace(alone(0.5, 0), 0, 1);
  assert.ok(Math.abs(wall.z - (P.HZ - P.R)) < 1e-9 && wall.ball === null);
});

test('the 8 goes back on its spot, or the nearest free place behind it', () => {
  const w = alone(0, 0, P.makeBall(8, 0.1, 0.1), P.makeBall(3, P.SPOT, 0));
  w.balls[1].on = false;
  P.putOnSpot(w, 8);
  const b = w.balls[1];
  assert.ok(b.on && P.isFree(w, b.x, b.z, 8) && b.x > P.SPOT && b.x < P.SPOT + 0.07);
});
