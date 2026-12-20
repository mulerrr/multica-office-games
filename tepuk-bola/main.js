// Tepuk bola: what is special about it. The turns and the pulling are in shared/match.js.
import { play } from '../shared/match.js';
import { make, isYou } from '../shared/hud.js';
import { push } from '../shared/discs.js';
import * as P from './pitch.js';
import { afterTap, GOALS, newMatch } from './rules.js';
import { choose } from './opponent.js';
import { dress, SHIRTS } from './cards.js';
import { steps } from './howto.js';
import Thinker from './thinker.js?worker&inline';
import kit from './assets/room.glb?url';

const speedOf = (power) => 0.35 + (P.MAX_SPEED - 0.35) * power;
const powerOf = (speed) => Math.max(0, (speed - 0.35) / (P.MAX_SPEED - 0.35));

play({
  title: 'Tepuk Bola', steps, Thinker, choose, dress, newMatch,
  stage: {
    kit, height: 0.8005, size: [1.26, 0.8],
    places: { rival: [1.1, 0], seats: [[0.5, -1.05], [-0.45, -1.1], [1.6, -0.9], [-1.5, -0.8]] },
    seat: (player, tall, watch) => (watch ? { eye: tall ? [-1.7, 0.85, 0.5] : [-0.65, 0.56, 1.2], at: [0.22, 0.12, -0.08], fov: tall ? 56 : 50 } : tall ? { eye: [-1.25, 1.35, 0], at: [-0.02, 0, 0], fov: 50 } : { eye: [0, 0.84, 0.84], at: [0, 0, 0.02], fov: 48 }),
    spin: (player, tall) => (tall ? -Math.PI / 2 : 0),
  },
  width: 0.005, walls: [P.HX, P.HZ], full: 0.2, reach: { easy: 0.22, normal: 0.1, hard: 0 },
  setUp: (match) => P.setUp(match.turn),
  ready() {},
  grab(world, match, p, near) {
    const mine = world.discs.filter((d) => P.sideOf(d.id) === match.turn), far = (d) => Math.hypot(d.x - p.x, d.z - p.z);
    const d = mine.reduce((a, b) => (far(b) < far(a) ? b : a));
    return far(d) < d.r + near + 0.01 ? d : null;
  },
  shot: (match, d, dx, dz, power) => ({ id: d.id, angle: Math.atan2(dz, dx), speed: speedOf(power) }),
  way: (match, { id, angle, speed }) => ({ id, dx: Math.cos(angle), dz: Math.sin(angle), power: powerOf(speed) }),
  lay() {},
  start(world, match, { id, angle, speed }) { push(world, world.discs[id], Math.cos(angle), Math.sin(angle), speed); },
  tick: P.tick,
  done: (world) => P.scored(world) !== null && world.time > 0 && Math.hypot(world.discs[0].vx, world.discs[0].vz) < 0.05,
  after(match, world) {
    const goal = P.scored(world), next = afterTap(match, goal);
    for (const d of world.discs) d.vx = d.vz = 0;
    world.events = [];
    return { match: next, world: goal === null || next.winner !== null ? world : P.setUp(next.turn) };
  },
  look: (world) => P.ballOf(world),
  shows: ({ score }) => [0, 1].map((p) => {
    const shirt = make('i', 'shirt');
    shirt.style.setProperty('--c', SHIRTS[p]);
    const balls = Array.from({ length: GOALS }, (_, i) => { const b = make('i', i < score[p] ? '' : 'empty'); b.style.setProperty('--c', '#fff8e2'); return b; });
    return { items: p ? [...balls, make('b', '', score[p]), shirt] : [shirt, make('b', '', score[p]), ...balls], title: `${score[p]} of ${GOALS} goals` };
  }),
  news({ last, score, turn }, names) {
    const me = names[turn];
    if (!last) return isYou(me) ? 'You kick off. Your shirts are red.' : `${me} kicks off.`;
    if (last.goal === null) return '';
    return `${last.own ? 'Own goal!' : 'Goal!'} ${score[0]} – ${score[1]}. ${isYou(me) ? 'You kick' : `${me} kicks`} off.`;
  },
  end: ({ winner, score, last }, names) => [isYou(names[winner]) ? 'You win!' : `${names[winner]} wins`, `${score[winner]} – ${score[1 - winner]}${last.own ? ', with an own goal at the end' : ''}.`],
  what: ({ last }) => (last.goal === null ? null : last.own ? 'oh' : 'clap'),
});
