// Karambol, kept simple. Players are 0 and 1. Only what happened; no board here.
// Each player has nine of a colour. The last piece only counts once the queen is covered.
export const NINE = 9;
// queen: 'board' | 'waiting' (the player on turn potted her, and has to cover her) | 0 | 1 (covered by)
export const newMatch = (breaker = 0) => ({ breaker, turn: breaker, colours: breaker === 0 ? ['white', 'black'] : ['black', 'white'], in: [0, 0], queen: 'board', winner: null, last: null });

// kinds: what went in during the shot: 'white' | 'black' | 'queen' | 'striker'.
// Returns { match, back }: back lists the kinds that return to the middle.
// last: { by, foul, own, other, queen: null | 'potted' | 'covered' | 'back' | 'early', held: whose last piece came back, again }
export function afterShot(match, kinds) {
  const me = match.turn, you = 1 - me, mine = match.colours[me], theirs = match.colours[you];
  const count = (k) => kinds.filter((o) => o === k).length;
  const own = count(mine), other = count(theirs), foul = count('striker') > 0, saw = count('queen') > 0;
  const back = [], now = [...match.in];
  const give = (kind, n = 1) => { for (let i = 0; i < n; i++) back.push(kind); };
  const last = { by: me, foul, own, other, queen: null, held: null, again: false };
  let queen = match.queen, stays = foul ? 0 : own;

  now[you] += other;
  if (foul) { // what was potted comes back, and one more
    give(mine, own);
    if (now[me] > 0) { now[me] -= 1; give(mine); }
    if (saw || queen === 'waiting') { give('queen'); queen = 'board'; last.queen = 'back'; }
  } else {
    if (saw || queen === 'waiting') {
      if (own) { queen = me; last.queen = 'covered'; }
      else if (queen === 'waiting') { queen = 'board'; give('queen'); last.queen = 'back'; }
      else if (now[me] > 0) { queen = 'waiting'; last.queen = 'potted'; }
      else { give('queen'); last.queen = 'early'; }
    }
    now[me] += own;
  }
  for (const p of [me, you]) {
    if (now[p] < NINE || queen === 0 || queen === 1) continue;
    now[p] -= 1; give(match.colours[p]);
    last.held = p;
    if (p === me) stays -= 1;
  }
  const winner = [me, you].find((p) => now[p] >= NINE) ?? null;
  last.again = !foul && (stays > 0 || last.queen === 'potted');
  return { match: { ...match, in: now, queen, winner, last, turn: winner !== null || last.again ? me : you }, back };
}
