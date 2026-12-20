// Choosing a kick: try many on a copy of the pitch, try the best again with a wrong aim, keep the one that
// stands that best, then aim slightly wrong on purpose.
import { ahead, ballOf, getReady, GOAL, HX, HZ, scored, tryKick } from './pitch.js';
import { afterKick } from './rules.js';
import { gauss } from '../shared/discs.js';

// turn, pace: how wrong it aims, in radians and as a part of the power; sees: the part of the kicks it
// thinks of; best, again: how many of the best kicks are tried again with a wrong aim, and how often;
// next: how many of those are judged by the best kick that can follow
const LEVELS = {
  easy: { turn: 0.16, pace: 0.16, sees: 0.25, best: 0, again: 0, next: 0 },
  normal: { turn: 0.07, pace: 0.08, sees: 0.7, best: 8, again: 4, next: 0 },
  hard: { turn: 0.025, pace: 0.03, sees: 1, best: 14, again: 8, next: 6 },
};

function* kicks(world, { kicker: id, turn }, quick) {
  const ball = ballOf(world), s = ahead(turn), front = s > 0 ? 0 : Math.PI;
  for (let i = -4; i <= 4; i++) { // at the goal
    const angle = Math.atan2(i * (GOAL / 4.6) - ball.z, s * HX - ball.x);
    for (const power of quick ? [1] : [0.6, 1]) yield { id, angle, power, kind: 'ground' };
  }
  const fan = quick ? 5 : 12;
  for (let i = -fan; i <= fan; i++) { // over them, or around
    const angle = front + (i / fan) * 1.25;
    for (const kind of ['chip', 'lob', 'curve']) for (const power of quick ? [0.8] : [0.4, 0.65, 0.95]) yield { id, angle, power, kind };
  }
  if (quick) return;
  for (let i = 0; i < 36; i++) for (const power of [0.2, 0.32, 0.45, 0.65]) yield { id, angle: (i / 36) * 2 * Math.PI, power, kind: 'ground' };
}
const near = (ball, x) => Math.max(0, 1 - Math.hypot(ball.x - x, ball.z) / 0.7);
// What a kick brought, for the side that kicked. A goal outweighs everything else.
function worth(after, match) {
  const me = match.turn, goal = scored(after);
  if (goal !== null) return goal === me ? 100 : -100;
  const ball = ballOf(after), s = ahead(me), mine = afterKick(match, after).turn === me;
  return (mine ? 5 : -5) + near(ball, s * HX) * (mine ? 14 : 4) - near(ball, -s * HX) * (mine ? 4 : 14) - (Math.abs(ball.z) / HZ);
}
const off = (shot, [turn, pace]) => ({ ...shot, angle: shot.angle + turn, power: Math.max(0.05, Math.min(1, shot.power * (1 + pace))) });

// Returns a shot: { id, angle, power, kind }
export function choose(world, match, level = 'normal', random = Math.random) {
  const { turn, pace, sees, best: few, again, next } = LEVELS[level], miss = () => [gauss(random) * turn, gauss(random) * pace];
  let tried = [...kicks(world, match)].filter((_, i) => sees === 1 || i === 0 || random() < sees)
    .map((shot) => { const after = tryKick(world, shot); return { shot, after, good: worth(after, match) + random() * 0.3 }; })
    .sort((a, b) => b.good - a.good);
  if (few) {
    const misses = Array.from({ length: again }, miss); // the same for every kick, so luck does not decide
    tried = tried.slice(0, few)
      .map((t) => ({ ...t, good: misses.reduce((sum, m) => sum + worth(tryKick(world, off(t.shot, m)), match), 0) / again }))
      .sort((a, b) => b.good - a.good);
  }
  if (next && tried[0].good < 45) { // no goal to count on: what comes after it?
    tried = tried.slice(0, next).map((t) => {
      if (scored(t.after) !== null) return t;
      const then = afterKick(match, t.after), there = getReady({ ...t.after, discs: t.after.discs.map((d) => ({ ...d })) }, then);
      let top = -Infinity;
      for (const shot of kicks(there, then, true)) top = Math.max(top, worth(tryKick(there, shot), then));
      return { ...t, good: t.good + 0.3 * (then.turn === match.turn ? top : -top) };
    }).sort((a, b) => b.good - a.good);
  }
  return off(tried[0].shot, miss());
}
