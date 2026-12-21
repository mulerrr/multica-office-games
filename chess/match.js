// One match of chess, as plain JSON, so it is also what is saved. Player 0 is "You" (or Player 1),
// player 1 the agent (or Player 2). Nothing on screen here.
import { START, fromFen, play, fromUci, key, outcome } from './engine.js';

const AGAINST = ['agent', 'two'], LEVELS = ['easy', 'normal', 'hard'], SIDES = ['random', 'white', 'black'];

// side: 'random' | 'white' | 'black', for player 0 against the agent. With a coworker player 0 starts as white.
export function newMatch({ against, level, names, side = 'random', random = Math.random }) {
  const white = against === 'two' || side === 'white' ? 0 : side === 'black' ? 1 : random() < 0.5 ? 0 : 1;
  return { against, level, names: [...names], side, white, moves: [], resigned: null };
}

// The same people again; coworkers swap colours.
export function rematch(match, random = Math.random) {
  const next = newMatch({ ...match, random });
  if (match.against === 'two') next.white = 1 - match.white;
  return next;
}

const moverOf = (match, i) => (i % 2 === 0 ? match.white : 1 - match.white);

export function stateOf(match) {
  let pos = fromFen(START), last = null;
  const keys = [key(pos)], taken = [[], []];
  match.moves.forEach((u, i) => {
    const m = fromUci(pos, u);
    if (!m) throw new Error(`Not a legal move: ${u}`);
    if (m.captured) taken[moverOf(match, i)].push(m.captured.toLowerCase());
    pos = play(pos, m);
    keys.push(key(pos));
    last = m;
  });
  const turn = moverOf(match, match.moves.length);
  let end = null;
  if (match.resigned !== null) end = { winner: 1 - match.resigned, why: 'resigned' };
  else {
    const o = outcome(pos, keys);
    if (o) end = { winner: o.winner === null ? null : o.winner === 'w' ? match.white : 1 - match.white, why: o.why };
  }
  return { pos, keys, last, turn, outcome: end, taken };
}

export function move(match, u) {
  const { pos, outcome: over } = stateOf(match);
  if (over) throw new Error('The match is over');
  if (!fromUci(pos, u)) throw new Error(`Not a legal move: ${u}`);
  return { ...match, moves: [...match.moves, u] };
}

const mineIn = (match) => match.moves.some((_, i) => moverOf(match, i) === 0);
export const canUndo = (match) => match.against === 'agent' && match.level === 'easy' && !stateOf(match).outcome && mineIn(match);

// Takes back your last move, and the agent's answer to it if it came.
export function undo(match) {
  const moves = [...match.moves];
  while (moves.length) { const i = moves.length - 1; moves.pop(); if (moverOf(match, i) === 0) break; }
  return { ...match, moves };
}

export function resign(match, player) {
  if (stateOf(match).outcome) throw new Error('The match is over');
  return { ...match, resigned: player };
}

// A saved match, or null when it is not one that can be played on.
export function restore(saved) {
  try {
    if (!saved || typeof saved !== 'object') return null;
    const { against, level, names, side = 'random', white, moves, resigned = null } = saved;
    if (!AGAINST.includes(against) || !LEVELS.includes(level) || !SIDES.includes(side)) return null;
    if (!Array.isArray(names) || names.length !== 2 || !names.every((n) => typeof n === 'string' && n.length <= 40)) return null;
    if (white !== 0 && white !== 1) return null;
    if (resigned !== null && resigned !== 0 && resigned !== 1) return null;
    if (!Array.isArray(moves) || !moves.every((u) => typeof u === 'string')) return null;
    let match = { against, level, names: [...names], side, white, moves: [], resigned: null };
    for (const u of moves) match = move(match, u);
    return { ...match, resigned };
  } catch {
    return null;
  }
}
