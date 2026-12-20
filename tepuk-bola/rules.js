// Tepuk bola: the card nearest to the ball kicks it, whoever it belongs to; a side may kick three times in
// a row, then the other side has it. First to three goals.
import { ahead, ballOf, isKeeper, nearest, scored, sideOf, strikerOf } from './pitch.js';

export const GOALS = 3, TAPS = 3;
// kicker: the card that kicks; row: kicks its side has had in a row; held: { id: [x, z] } cards that stay
// forward while their side attacks; last: { by, goal, own, pass, limit }
export const newMatch = (starts = 0) => ({ starts, turn: starts, kicker: strikerOf(starts), row: 0, held: {}, score: [0, 0], winner: null, last: null });

// world: as it is when the ball lies still or is in a goal. After a goal everyone goes back and the side
// that let it in starts.
export function afterKick(match, world) {
  const by = match.turn, goal = scored(world), ball = ballOf(world);
  if (goal !== null) {
    const score = match.score.map((n, side) => n + (side === goal ? 1 : 0)), turn = 1 - goal;
    return { ...match, score, turn, kicker: strikerOf(turn), row: 0, held: {}, last: { by, goal, own: goal !== by, pass: false, limit: false }, winner: score[goal] >= GOALS ? goal : null };
  }
  const row = match.row + 1, me = world.discs[match.kicker], s = ahead(by);
  let held = match.held;
  if (!isKeeper(match.kicker) && me.x * s > 0.08) held = { ...held, [match.kicker]: [me.x, me.z] };
  let kicker = nearest(ball, held), limit = false;
  if (sideOf(kicker) === by && row >= TAPS) { limit = true; kicker = nearest(ball, held, 1 - by); }
  const turn = sideOf(kicker), same = turn === by;
  if (!same || ball.x * s < 0) held = {};
  return { ...match, turn, kicker, held, row: same ? row : 0, last: { by, goal: null, own: false, pass: same && kicker !== match.kicker, limit } };
}
