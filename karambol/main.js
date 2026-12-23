// Karambol: what is special about it. The turns and the pulling are in shared/match.js.
import { play } from '../shared/match.js';
import { make, isYou } from '../shared/hud.js';
import * as B from './board.js';
import { push } from '../shared/discs.js';
import { afterShot, newMatch, NINE } from './rules.js';
import { choose } from './opponent.js';
import { dress } from './pieces.js';
import { steps } from './howto.js';
import Thinker from './thinker.js?worker&inline';
import kit from './assets/room.glb?url';

const speedOf = (power) => 0.3 + (B.MAX_SPEED - 0.3) * power ** 1.5;
const powerOf = (speed) => Math.max(0, (speed - 0.3) / (B.MAX_SPEED - 0.3)) ** (1 / 1.5);
const COLOUR = { white: '#f6ecd2', black: '#2b2724', queen: '#d8392b' };
const dot = (colour) => { const i = make('i', colour ? '' : 'gone'); if (colour) i.style.setProperty('--c', COLOUR[colour]); return i; };
const has = (name) => (isYou(name) ? 'have' : 'has');

play({
  title: 'Karambol', steps, Thinker, choose, dress, newMatch,
  stage: {
    kit, piece: 'carrom', height: 0.7255, size: [0.96, 0.96],
    places: { rival: [0, -0.95], seats: [[1.35, -0.75], [-1.3, -0.95], [1.55, 0.25], [-1.6, 0.1]] },
    seat(player, tall, watch) {
      const s = player === 0 ? 1 : -1;
      if (watch) return { eye: [0.35, tall ? 0.75 : 0.56, tall ? 1.7 : 1.3], at: [0, 0.2, -0.25], fov: tall ? 56 : 50 };
      return tall ? { eye: [0, 1.45, 1.1 * s], at: [0, 0, 0.02 * s], fov: 52 } : { eye: [0, 0.84, 0.86 * s], at: [0, 0, 0.03 * s], fov: 48 };
    },
    spin: (player) => (player === 0 ? 0 : Math.PI),
  },
  width: 0.004, walls: [B.HALF, B.HALF], full: 0.2, reach: { easy: 0.16, normal: 0.07, hard: 0 },
  setUp: () => B.setUp(),
  ready(world, match) { B.putStriker(world, match.turn, B.standNear(world, match.turn, 0)); },
  grab(world, match, p, near) { const d = B.striker(world); return Math.hypot(p.x - d.x, p.z - d.z) < d.r + near ? d : null; },
  slide(world, match, p) { B.putStriker(world, match.turn, B.standNear(world, match.turn, p.x)); },
  nudge(world, match, by) {
    const to = B.striker(world).x + (match.turn === 0 ? by : -by), near = B.standNear(world, match.turn, to);
    if ((near - B.striker(world).x) * (to - B.striker(world).x) > 0) B.putStriker(world, match.turn, near);
    else for (let x = to; Math.abs(x) <= B.BASE_X; x += Math.sign(to - B.striker(world).x) * 0.002) if (B.canStand(world, match.turn, x)) { B.putStriker(world, match.turn, x); break; } // over a piece
  },
  shot: (match, d, dx, dz, power) => ({ x: d.x, angle: match.turn === 0 ? Math.atan2(dx, -dz) : Math.atan2(-dx, dz), speed: speedOf(power) }),
  way(match, { angle, speed }) { const [dx, dz] = B.forward(match.turn, angle); return { id: 0, dx, dz, power: powerOf(speed) }; },
  lay(world, match, shot) { B.putStriker(world, match.turn, shot.x); },
  start(world, match, { x, angle, speed }) { B.putStriker(world, match.turn, x); push(world, B.striker(world), ...B.forward(match.turn, angle), speed); },
  tick: B.tick, done: () => false,
  after(match, world) {
    const { match: next, back } = afterShot(match, B.pottedIn(world.events).map(B.kindOf));
    B.striker(world).on = false;
    B.putBack(world, back);
    world.events = [];
    return { match: next, world };
  },
  look: (world) => B.striker(world),
  shows: (match) => [0, 1].map((p) => ({
    items: [...Array.from({ length: NINE }, (_, i) => dot(i < match.in[p] ? null : match.colours[p])), ...(match.queen === p || (match.queen === 'waiting' && match.turn === p) ? [dot('queen')] : [])],
    title: `${match.colours[p]}: ${NINE - match.in[p]} left`,
  })),
  news({ last, turn, colours }, names) {
    const me = names[turn];
    if (!last) return `${isYou(me) ? 'You break' : `${me} breaks`}, with ${colours[turn]}.`;
    const by = names[last.by];
    if (last.held !== null) return 'The last piece comes back: the queen is not covered yet.';
    if (last.foul) return `Foul: the striker went in.${last.own || last.queen === 'back' ? ' What was potted comes back.' : ''}`;
    if (last.queen === 'covered') return `${by} ${has(by)} covered the queen!`;
    if (last.queen === 'potted') return `The queen is in. Now ${isYou(by) ? 'pot one of yours' : `${by} must pot one`} to cover her.`;
    if (last.queen === 'back') return 'The queen was not covered and comes back.';
    if (last.queen === 'early') return 'The queen comes back: pot one of your own first.';
    if (last.other && !last.own) return `${by} potted a ${colours[1 - last.by]} piece.`;
    return '';
  },
  end: ({ winner, in: potted, queen }, names) => [isYou(names[winner]) ? 'You win!' : `${names[winner]} wins`, `${NINE} to ${potted[1 - winner]}. ${isYou(names[queen]) ? 'You' : names[queen]} covered the queen.`],
  what: ({ last }) => (last.foul || last.queen === 'back' || last.held !== null ? 'oh' : last.own || last.queen ? 'clap' : null),
});
