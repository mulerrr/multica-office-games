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
    kit, piece: 'tapfootball', height: 0.8005, size: [1.26, 0.8],
    places: { rival: [1.1, 0], seats: [[0.5, -1.05], [-0.45, -1.1], [1.6, -0.9], [-1.5, -0.8]] },
    // behind and above the kicker, looking where its side plays to
    seat(player, tall, watch, { x, z, angle }) {
      const dx = Math.cos(angle), dz = Math.sin(angle), { back, up, ahead, fov } = tall ? { back: 0.5, up: 0.6, ahead: 0.13, fov: 62 } : { back: 0.44, up: 0.5, ahead: 0.15, fov: 54 };
      return { eye: [x - dx * back, up, z - dz * back], at: [x + dx * ahead, 0, z + dz * ahead], fov };
    },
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
  // The camera stays behind the ball as seen from one's own side, also while the other side kicks.
  // It keeps its direction while the ball rolls, and does not move at all while one aims.
  follow(world, match, player, still, dt, last) {
    const ball = P.ballOf(world), s = P.ahead(player), front = s > 0 ? 0 : Math.PI;
    if (still && last) return { ...last, moved: false };
    // towards the goal, never quite sideways; less so while the other side has the ball
    const turn = Math.atan2(-ball.z * s, Math.max(0.2, P.HX - ball.x * s)) * (match.turn === player ? 0.8 : 0.25);
    const to = { x: ball.x, z: ball.z, angle: world.by && last?.player === player ? last.angle : front + turn };
    if (last?.player !== player) return { ...to, player, moved: true };
    const k = 1 - Math.exp(-4.5 * dt), now = { player };
    for (const n of ['x', 'z', 'angle']) now[n] = last[n] + (to[n] - last[n]) * k;
    now.moved = Math.hypot(now.x - last.x, now.z - last.z, now.angle - last.angle) > 1e-5;
    return now;
  },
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
