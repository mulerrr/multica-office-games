// Choosing a tap: try many on a copy of the pitch, keep the best, then aim slightly wrong on purpose.
import { BALL, CARD, FIVE, GOAL, HX, MAX_SPEED, scored, sideOf, tryTap } from './pitch.js';
import { gauss } from '../shared/discs.js';

// wrong: aim error in radians; sides: how many ways to touch the ball; replies: how many of the best taps
// are judged by the other side's best answer
const LEVELS = { easy: { wrong: 0.09, sides: 3, replies: 0 }, normal: { wrong: 0.028, sides: 6, replies: 0 }, hard: { wrong: 0.007, sides: 9, replies: 6 } };
const SPEEDS = [0.9, 1.6, MAX_SPEED];

// Every card at the ball, full on and more and more to a side.
function taps(world, side, sides, speeds = SPEEDS) {
  const ball = world.discs[0], out = [], touch = BALL.r + CARD.r;
  for (let id = 1 + side * FIVE; id <= FIVE + side * FIVE; id++) {
    const c = world.discs[id], x = ball.x - c.x, z = ball.z - c.z, to = Math.atan2(z, x), widest = Math.asin(Math.min(1, touch / Math.hypot(x, z)));
    for (let i = -sides; i <= sides; i++) for (const speed of speeds) out.push({ id, angle: to + (i / (sides + 0.6)) * widest, speed });
  }
  return out;
}
// How good the pitch looks for a side once everything stands still.
function worth(world, side) {
  const goal = scored(world);
  if (goal !== null) return goal === side ? 100 : -100;
  const s = side === 0 ? 1 : -1, ball = world.discs[0], wide = Math.max(0, Math.abs(ball.z) - GOAL);
  const near = (x) => Math.max(0, 1 - Math.hypot(ball.x - x, wide) / 0.5);
  let ready = 0; // cards behind the ball can play it well
  for (const c of world.discs) {
    if (c.id === 0) continue;
    const mine = sideOf(c.id) === side, dir = mine ? s : -s;
    if ((ball.x - c.x) * dir > 0) ready += ((mine ? 1 : -1) * 0.08) / (0.08 + Math.hypot(c.x - ball.x, c.z - ball.z));
  }
  return ball.x * s * 4 + near(s * HX) * 3 - near(-s * HX) * 5 + ready;
}

// Returns { id, angle, speed }
export function choose(world, match, level = 'normal', random = Math.random) {
  const { wrong, sides, replies } = LEVELS[level], me = match.turn;
  const tried = taps(world, me, sides)
    .map((t) => { const after = tryTap(world, t); return { ...t, after, good: worth(after, me) + random() * 0.15 }; })
    .sort((a, b) => b.good - a.good);
  let best = tried[0];
  if (replies && best.good < 90) {
    best = tried.slice(0, replies).map((t) => {
      const answer = Math.max(...taps(t.after, 1 - me, 2, [1.6, MAX_SPEED]).map((r) => worth(tryTap(t.after, r), 1 - me)));
      return { ...t, good: t.good * 0.4 - answer };
    }).reduce((a, b) => (b.good > a.good ? b : a));
  }
  return { id: best.id, angle: best.angle + gauss(random) * wrong, speed: Math.max(0.5, Math.min(MAX_SPEED, best.speed * (1 + gauss(random) * wrong))) };
}
