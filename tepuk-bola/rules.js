// Tepuk bola: take turns, one tap each, first to three goals.
export const GOALS = 3;
export const newMatch = (starts = 0) => ({ starts, turn: starts, score: [0, 0], winner: null, last: null });

// scored: the side that gets the goal, or null. last: { by, goal, own }; after a goal everyone goes back
// and the side that conceded starts.
export function afterTap(match, scored) {
  const last = { by: match.turn, goal: scored, own: scored !== null && scored !== match.turn };
  if (scored === null) return { ...match, turn: 1 - match.turn, last };
  const score = match.score.map((n, side) => n + (side === scored ? 1 : 0));
  return { ...match, score, last, turn: 1 - scored, winner: score[scored] >= GOALS ? scored : null };
}
