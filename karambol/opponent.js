// Choosing a shot: try many on a copy of the board, keep the best, then aim slightly wrong on purpose.
import { baseOf, BASE_X, canStand, kindOf, MAX_SPEED, PIECE, POCKETS, pottedIn, QUEEN, standNear, STRIKER, tryShot } from './board.js';
import { afterShot } from './rules.js';
import { gauss } from '../shared/discs.js';

// wrong: aim error in radians; tries: shots to try; careful: prefers shots that forgive a small error
const LEVELS = { easy: { wrong: 0.05, tries: 70 }, normal: { wrong: 0.018, tries: 200 }, hard: { wrong: 0.004, tries: 420, careful: true } };

// Shots that send a piece straight at a pocket, the likeliest first.
function direct(world, player, wanted) {
  const out = [], z = baseOf(player), reach = PIECE.r + STRIKER.r, ahead = player === 0 ? -1 : 1;
  const stands = Array.from({ length: 21 }, (_, i) => ((i - 10) / 10) * BASE_X).filter((x) => canStand(world, player, x));
  for (const d of world.discs) {
    if (!d.on || !wanted(d.id)) continue;
    for (const p of POCKETS) {
      const px = p.x - d.x, pz = p.z - d.z, far = Math.hypot(px, pz) || 1e-6;
      const gx = d.x - (px / far) * reach, gz = d.z - (pz / far) * reach; // where the striker is when they touch
      for (const x of stands) {
        const sx = gx - x, sz = (gz - z) * ahead, way = Math.hypot(sx, sz), cut = (sx * px + (gz - z) * pz) / way / far;
        const angle = Math.atan2(player === 0 ? sx : -sx, sz);
        if (sz < 0.01 || cut < 0.25 || Math.abs(angle) > 1.3) continue;
        const speed = Math.min(MAX_SPEED, Math.sqrt(2.2 * (way + (far * 1.6) / cut ** 2)) * 1.1 + 0.3);
        out.push({ x, angle, speed, likely: cut * 2 - far - way * 0.5 });
      }
    }
  }
  return out.sort((a, b) => b.likely - a.likely);
}

function worth(match, events) {
  const me = match.turn, { match: next } = afterShot(match, pottedIn(events).map(kindOf));
  if (next.winner !== null) return next.winner === me ? 1000 : -1000;
  const gain = next.in[me] - match.in[me] - (next.in[1 - me] - match.in[1 - me]);
  const queen = next.queen === match.queen ? 0 : next.queen === me ? 3 : next.queen === 'waiting' ? 1.2 : 0;
  return gain * 2 + queen + (next.last.again ? 2 : 0) - (next.last.foul ? 3 : 0);
}

// Returns { x, angle, speed }: always a shot that can be played.
export function choose(world, match, level = 'normal', random = Math.random) {
  const { wrong, tries, careful } = LEVELS[level], me = match.turn, mine = match.colours[me];
  const wanted = (id) => kindOf(id) === mine || (id === QUEEN && match.in[me] > 0);
  const shots = match.last ? direct(world, me, wanted).slice(0, Math.round(tries * 0.75)) : [];
  for (let i = 0; shots.length < tries && i < tries * 10; i++) { // and some luck: cushions, crowds
    const x = (random() * 2 - 1) * BASE_X;
    if (canStand(world, me, x)) shots.push({ x, angle: (random() * 2 - 1) * (match.last ? 1.1 : 0.4), speed: 1.2 + random() * (MAX_SPEED - 1.2) });
  }
  let best = { x: standNear(world, me, 0), angle: 0, speed: 2, good: -Infinity };
  for (const shot of shots) {
    const after = tryShot(world, me, shot);
    let good = worth(match, after.events) + random() * 0.2;
    if (careful && good > 1) {
      const near = [-1, 1].map((s) => worth(match, tryShot(world, me, { ...shot, angle: shot.angle + s * 0.006 }).events));
      good = (good * 2 + near[0] + near[1]) / 4;
    }
    for (const d of after.discs) { // nothing in: at least bring its own pieces to the pockets
      if (d.on && kindOf(d.id) === mine) good += 0.01 / (0.15 + Math.min(...POCKETS.map((p) => Math.hypot(p.x - d.x, p.z - d.z))));
    }
    if (good > best.good) best = { ...shot, good };
  }
  return { x: best.x, angle: best.angle + gauss(random) * wrong, speed: Math.max(0.3, Math.min(MAX_SPEED, best.speed * (1 + gauss(random) * wrong * 1.5))) };
}
