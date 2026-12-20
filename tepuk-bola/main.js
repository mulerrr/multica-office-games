// Tepuk bola: what is special about it. The turns and the pulling are in shared/match.js.
import { play } from '../shared/match.js';
import { make, isYou } from '../shared/hud.js';
import * as P from './pitch.js';
import { afterKick, GOALS, newMatch, TAPS } from './rules.js';
import { choose } from './opponent.js';
import { makeAimer } from './aimer.js';
import { dress, SHIRTS } from './cards.js';
import { steps } from './howto.js';
import Thinker from './thinker.js?worker&inline';
import kit from './assets/room.glb?url';

const standing = (match) => P.getReady(P.newWorld(), match);

play({
  title: 'Tepuk Bola', rules: 2, steps, Thinker, choose, dress, newMatch, aimer: makeAimer,
  stage: {
    kit, height: 0.8005, size: [1.26, 0.8],
    places: { rival: [1.1, 0], seats: [[0.5, -1.05], [-0.45, -1.1], [1.6, -0.9], [-1.5, -0.8]] },
    seat: (player, tall, watch) => (watch ? { eye: tall ? [-1.7, 0.85, 0.5] : [-0.65, 0.56, 1.2], at: [0.22, 0.12, -0.08], fov: tall ? 56 : 50 } : tall ? { eye: [-1.25, 1.35, 0], at: [-0.02, 0, 0], fov: 50 } : { eye: [0, 0.84, 0.84], at: [0, 0, 0.02], fov: 48 }),
    spin: (player, tall) => (tall ? -Math.PI / 2 : 0),
  },
  full: 0.2, reach: {},
  kinds: [
    { id: 'ground', name: 'Ground', title: 'Along the grass: passes and hard shots' },
    { id: 'chip', name: 'Chip', title: 'Over one card' },
    { id: 'lob', name: 'Lob', title: 'High, and down sooner' },
    { id: 'curve', name: 'Curve', title: 'Bends towards the goal' },
  ],
  setUp: standing,
  ready(world, match) { P.getReady(world, match); },
  // pull from the ball, or from the card behind it
  grab(world, match, p, near) {
    const ball = P.ballOf(world), card = world.discs[match.kicker], far = (d) => Math.hypot(d.x - p.x, d.z - p.z);
    return far(ball) < ball.r + near + 0.018 || far(card) < card.r + near ? ball : null;
  },
  shot: (match, ball, dx, dz, power, kind) => ({ id: match.kicker, angle: Math.atan2(dz, dx), power, kind }),
  way: (match, { angle, power }) => ({ id: 0, dx: Math.cos(angle), dz: Math.sin(angle), power }),
  aim(world, match, dx, dz) { P.stand(world, match.kicker, Math.atan2(dz, dx)); },
  lay() {},
  start(world, match, shot) { P.kick(world, shot); },
  tick: P.tick, step: P.STEP, still: P.still, done: P.done,
  after(match, world) {
    const next = afterKick(match, world);
    if (next.winner !== null) { Object.assign(P.ballOf(world), { vx: 0, vz: 0 }); return { match: next, world }; }
    return { match: next, world: next.last.goal === null ? P.getReady(world, next) : standing(next) };
  },
  look: (world) => P.ballOf(world),
  shows: ({ score }) => [0, 1].map((p) => {
    const shirt = make('i', 'shirt');
    shirt.style.setProperty('--c', SHIRTS[p]);
    const balls = Array.from({ length: GOALS }, (_, i) => { const b = make('i', i < score[p] ? '' : 'empty'); b.style.setProperty('--c', '#fff8e2'); return b; });
    return { items: p ? [...balls, make('b', '', score[p]), shirt] : [shirt, make('b', '', score[p]), ...balls], title: `${score[p]} of ${GOALS} goals` };
  }),
  news({ last, score, turn, row }, names) {
    const me = names[turn];
    if (!last) return isYou(me) ? 'You kick off. Your shirts are red.' : `${me} kicks off.`;
    if (last.goal !== null) return `${last.own ? 'Own goal!' : 'Goal!'} ${score[0]} – ${score[1]}. ${isYou(me) ? 'You kick' : `${me} kicks`} off.`;
    if (last.limit) return `${TAPS} kicks in a row are the most.`;
    if (turn === last.by) return `${last.pass ? 'Good pass!' : 'Still yours.'} Kick ${row + 1} of ${TAPS}.`;
    return 'The nearest card has the ball.';
  },
  end: ({ winner, score, last }, names) => [isYou(names[winner]) ? 'You win!' : `${names[winner]} wins`, `${score[winner]} – ${score[1 - winner]}${last.own ? ', with an own goal at the end' : ''}.`],
  what: ({ last }) => (last.goal === null ? null : last.own ? 'oh' : 'clap'),
});
