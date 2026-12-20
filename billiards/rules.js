// 8-ball, kept simple. Players are 0 and 1. No three.js and no table here, only what happened.
export const kindOf = (n) => (n === 8 ? 'eight' : n < 8 ? 'solid' : 'stripe');
const other = (kind) => (kind === 'solid' ? 'stripe' : 'solid');

// kinds: what each player plays, null while the table is open. hand: the cue ball may be placed anywhere.
export const newMatch = (breaker = 0) => ({ breaker, turn: breaker, kinds: [null, null], breaking: true, hand: false, winner: null, last: null });

// table: numbers of the balls still on the table
export const cleared = (match, table, player = match.turn) => !!match.kinds[player] && !table.some((n) => n && kindOf(n) === match.kinds[player]);
// The balls the player may hit first.
export function targets(match, table) {
  const balls = table.filter((n) => n && n !== 8);
  if (match.breaking || !match.kinds[match.turn]) return balls;
  return cleared(match, table) ? [8] : balls.filter((n) => kindOf(n) === match.kinds[match.turn]);
}

// before: balls on the table before the shot. shot: { first, rail, pots } from physics.js.
// called: the pocket chosen for the 8. Returns the next state; last says what happened:
// { by, foul: null | 'potted-cue' | 'nothing-hit' | 'wrong-ball' | 'no-rail', potted, kind, eight, again }
export function afterShot(match, before, shot, called = null) {
  const me = match.turn, you = 1 - me;
  const potted = shot.pots.map((p) => p.ball).filter((n) => n !== 0);
  const foul = shot.pots.some((p) => p.ball === 0) ? 'potted-cue'
    : shot.first === null ? 'nothing-hit'
    : !targets(match, before).includes(shot.first) && !(match.breaking && shot.first === 8) ? 'wrong-ball'
    : !shot.rail ? 'no-rail' : null;
  const last = { by: me, foul, potted, kind: null, eight: null, again: false };
  const eight = shot.pots.find((p) => p.ball === 8);

  if (eight && !match.breaking) {
    const won = !foul && cleared(match, before) && eight.pocket === called;
    last.eight = won ? 'won' : !cleared(match, before) ? 'early' : foul ? 'foul' : 'wrong-pocket';
    return { ...match, hand: false, winner: won ? me : you, last };
  }
  if (eight) last.eight = 'respot';

  const mine = potted.filter((n) => n !== 8);
  let kinds = match.kinds;
  if (!match.breaking && !kinds[me] && !foul && mine.length) {
    last.kind = kindOf(mine[0]);
    kinds = me === 0 ? [last.kind, other(last.kind)] : [other(last.kind), last.kind];
  }
  last.again = !foul && (kinds[me] ? mine.some((n) => kindOf(n) === kinds[me]) : potted.length > 0);
  return { ...match, kinds, breaking: false, turn: last.again ? me : you, hand: !!foul, last };
}
