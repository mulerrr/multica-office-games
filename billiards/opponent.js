// The agent's shots: try some in the real physics, take the best one, and aim a little wrong.
// No three.js and no screen here; thinker.js runs it beside the game.
import * as P from './physics.js';
import { afterShot, cleared, targets } from './rules.js';

// error: how far off the aim is, in radians (the usual size of a miss). tries: pots looked at.
// ahead: how much the next ball counts. rehearse: goes at each good shot with its own error.
export const LEVELS = {
  easy: { error: 0.012, tries: 3, speeds: [2.6], tops: [0], ahead: 0, rehearse: 0, sweep: 24 },
  normal: { error: 0.0045, tries: 5, speeds: [1.8, 3], tops: [0], ahead: 0.35, rehearse: 2, sweep: 48 },
  hard: { error: 0.0013, tries: 8, speeds: [1.4, 2.2, 3.4], tops: [0, 0.6, -0.6], ahead: 0.8, rehearse: 4, sweep: 72 },
};
const TIME = 2500; // ms; a slow PC tries fewer shots

const bell = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const onTable = (world) => world.balls.filter((b) => b.on).map((b) => b.n);

// Is the way from a to b free for a ball? skip: numbers that do not count.
function free(world, ax, az, bx, bz, skip) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-9;
  return !world.balls.some((o) => {
    if (!o.on || skip.includes(o.n)) return false;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / (len * len)));
    return Math.hypot(o.x - ax - dx * t, o.z - az - dz * t) < 2 * P.R;
  });
}

// Straight pots for these balls, the surest first: { ball, pocket, angle, sure }. With `from` null
// the cue ball may be put anywhere, and each pot says where.
function pots(world, may, error, from) {
  const found = [];
  for (const b of world.balls) {
    if (!b.on || !may.includes(b.n)) continue;
    P.POCKETS.forEach((p, pocket) => {
      // aim at the pocket's mouth: a middle pocket takes no ball that comes along the cushion
      const px = p.x * 0.985, pz = p.z * 0.97, far = Math.hypot(px - b.x, pz - b.z), ux = (px - b.x) / far, uz = (pz - b.z) / far;
      const straight = p.x ? 1 : Math.abs(uz);
      if (straight < 0.5 || !free(world, b.x, b.z, px, pz, [0, b.n])) return;
      const gx = b.x - ux * 2 * P.R, gz = b.z - uz * 2 * P.R; // where the cue ball must touch it
      if (Math.abs(gx) > P.HX - P.R || Math.abs(gz) > P.HZ - P.R) return;
      const add = (x, z, spot) => {
        const reach = Math.hypot(gx - x, gz - z) || 1e-9, cut = ((gx - x) * ux + (gz - z) * uz) / reach;
        if (cut < 0.25 || !free(world, x, z, gx, gz, [0, b.n])) return;
        const room = ((0.032 * straight) / far) * ((2 * P.R * cut) / reach); // how wrong the aim may be
        found.push({ ball: b.n, pocket, angle: Math.atan2(gz - z, gx - x), sure: 1 - Math.exp(-room / error), ...(spot && { spot }) });
      };
      if (from) add(from.x, from.z);
      else for (const turn of [0, 0.35, -0.35]) for (const back of [0.22, 0.45]) {
        const c = Math.cos(turn), s = Math.sin(turn), x = gx - (ux * c - uz * s) * back, z = gz - (ux * s + uz * c) * back;
        if (P.isFree(world, x, z)) add(x, z, { x, z });
      }
    });
  }
  return found.sort((a, b) => b.sure - a.sure);
}

function roll(world, shot, off = 0, harder = 1) {
  const w = P.copyWorld(world), a = shot.angle + off;
  if (shot.spot) Object.assign(w.balls[0], P.makeBall(0, shot.spot.x, shot.spot.z));
  P.strike(w, { dx: Math.cos(a), dz: Math.sin(a), speed: Math.min(P.MAX_SPEED, shot.speed * harder), top: shot.top });
  for (let i = 0; i < 15000 && !P.still(w); i++) P.step(w);
  return w;
}

// How good the table is after a shot, for the one who took it.
function worth(world, match, shot, level, off, harder) {
  const w = roll(world, shot, off, harder), next = afterShot(match, onTable(world), P.shotOf(w.events), shot.called);
  if (next.winner !== null) return next.winner === match.turn ? 10 : -10;
  if (next.last.foul) return -2;
  if (next.last.eight === 'respot') P.putOnSpot(w, 8);
  const sure = level.ahead && (pots(w, targets(next, onTable(w)), level.error, w.balls[0])[0]?.sure ?? 0);
  return next.last.again ? 1 + level.ahead * sure : -level.ahead * sure;
}

// Returns { spot: where to put the cue ball, or null, called, angle, speed, side, top }.
export function choose(world, match, name = 'normal', random = Math.random, time = TIME) {
  const level = LEVELS[name], table = onTable(world), end = performance.now() + time;
  const error = (shot) => ({ spot: null, called: null, side: 0, top: 0, ...shot, angle: shot.angle + bell(random) * level.error });
  if (match.breaking) {
    const c = world.balls[0];
    return error({ angle: Math.atan2(-c.z, P.SPOT - c.x), speed: 6.4 + random() * 0.9 });
  }
  const eight = cleared(match, table), may = targets(match, table), from = match.hand ? null : world.balls[0];
  let best = null;
  const consider = (shot) => {
    let value = worth(world, match, shot, level, 0, 1) + random() * 0.01;
    // a shot that only works when hit perfectly is no good
    if (level.rehearse && value > (best?.value ?? -Infinity) - 0.5) {
      for (let i = 0; i < level.rehearse; i++) value += worth(world, match, shot, level, bell(random) * level.error, 1 + bell(random) * 0.03);
      value /= level.rehearse + 1;
    }
    if (!best || value > best.value) best = { ...shot, value };
  };

  const seen = new Map(); // not the same ball from six places
  const some = pots(world, may, level.error, from).filter((p) => {
    const key = `${p.ball}/${p.pocket}`, n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return n < 2;
  }).slice(0, level.tries);
  for (const p of some) for (const speed of level.speeds) for (const top of level.tops) {
    if (performance.now() < end) consider({ spot: p.spot ?? null, angle: p.angle, speed, top, called: eight ? p.pocket : null });
  }

  // Nothing to pot: hit something allowed and leave little. Cushions may help, so try all around.
  if (!best || best.value < (level.ahead ? 0 : -1)) {
    let at = from;
    while (!at || (match.hand && !P.isFree(world, at.x, at.z))) at = { x: (random() - 0.5) * 2, z: random() - 0.5 };
    const spot = match.hand ? { x: at.x, z: at.z } : null, angles = [];
    for (const b of world.balls) {
      if (!b.on || !may.includes(b.n)) continue;
      const to = Math.atan2(b.z - at.z, b.x - at.x), wide = Math.asin(Math.min(1, (2 * P.R) / Math.hypot(b.x - at.x, b.z - at.z)));
      if (free(world, at.x, at.z, b.x, b.z, [0, b.n])) angles.push(to);
      for (const part of [-0.6, 0.6]) angles.push(to + wide * part);
    }
    const start = random() * 7;
    for (let i = 0; i < level.sweep; i++) angles.push(start + (i / level.sweep) * 2 * Math.PI);
    for (const angle of angles) {
      for (const speed of [1.3, 2.8]) if (!best || performance.now() < end) consider({ spot, angle, speed, top: 0, called: eight ? 0 : null });
    }
  }
  const { value, ...shot } = best;
  return error({ ...shot, speed: shot.speed * (1 + bell(random) * 0.03) });
}
