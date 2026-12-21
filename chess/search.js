// How the agent picks a move: alpha-beta over the engine's moves, deeper on harder levels.
import { legalMoves, play, inCheck, key, uci } from './engine.js';

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000, INF = 1e9;
// Square tables from white's side, rank 8 first (the usual simple ones).
const TABLE = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
// With few pieces left the king should come out.
const KING_LATE = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];

// The position's worth for the side to move, in hundredths of a pawn.
function worth(pos) {
  let score = 0, heavy = 0;
  for (const p of pos.board) if (p && 'qrQR'.includes(p)) heavy += VALUE[p.toLowerCase()];
  const late = heavy <= 1400;
  for (let s = 0; s < 64; s++) {
    const p = pos.board[s];
    if (!p) continue;
    const kind = p.toLowerCase(), white = p !== kind, at = white ? (7 - (s >> 3)) * 8 + (s & 7) : s;
    const v = VALUE[kind] + (kind === 'k' && late ? KING_LATE : TABLE[kind])[at];
    score += white ? v : -v;
  }
  return pos.turn === 'w' ? score : -score;
}

const order = (moves, first) => moves
  .map((m) => ({ m, k: (m === first ? 1e6 : 0) + (m.captured ? 10 * VALUE[m.captured.toLowerCase()] - VALUE[m.piece.toLowerCase()] + 1000 : 0) + (m.promotion ? VALUE[m.promotion] : 0) }))
  .sort((a, b) => b.k - a.k).map((x) => x.m);

class OutOfTime extends Error {}

function searcher(seen, deadline, now) {
  let nodes = 0;
  const line = [];
  const tick = () => { if (++nodes % 1024 === 0 && now() > deadline) throw new OutOfTime(); };
  function quiet(pos, alpha, beta, depth) {
    tick();
    const stand = worth(pos);
    if (stand >= beta || depth <= 0) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of order(legalMoves(pos).filter((x) => x.captured || x.promotion))) {
      const score = -quiet(play(pos, m), -beta, -alpha, depth - 1);
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }
  function search(pos, depth, alpha, beta, ply) {
    tick();
    if (ply > 0) {
      const k = key(pos);
      if (seen.has(k) || line.includes(k) || pos.half >= 100) return 0;
    }
    const moves = legalMoves(pos);
    if (!moves.length) return inCheck(pos) ? -(MATE - ply) : 0;
    if (depth <= 0) return quiet(pos, alpha, beta, 6);
    let best = -INF;
    line.push(key(pos));
    try {
      for (const m of order(moves)) {
        const score = -search(play(pos, m), depth - 1, -beta, -alpha, ply + 1);
        if (score > best) best = score;
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }
    } finally { line.pop(); }
    return best;
  }
  // Every root move whose score equals the best, the best first move of the list.
  function root(pos, moves, depth, first) {
    let alpha = -INF, best = [];
    for (const m of order(moves, first)) {
      const score = -search(play(pos, m), depth - 1, -INF, -(alpha - 1), 1);
      if (score > alpha) { alpha = score; best = [m]; } else if (score === alpha) best.push(m);
    }
    return { score: alpha, best };
  }
  // Every root move with its score, for the easy level's mistakes.
  const scored = (pos, moves, depth) => moves.map((m) => ({ m, score: -search(play(pos, m), depth - 1, -INF, INF, 1) }));
  return { root, scored };
}

// keys: the key of every position of the game so far, this one included. Returns a UCI move.
export function choose(pos, keys, level, { random = Math.random, now = () => performance.now() } = {}) {
  const moves = legalMoves(pos);
  if (moves.length === 1) return uci(moves[0]);
  for (const m of moves) { const after = play(pos, m); if (inCheck(after) && !legalMoves(after).length) return uci(m); }
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const seen = new Set(keys);
  if (level === 'hard') {
    const deadline = now() + 2000, { root } = searcher(seen, deadline, now);
    let best = root(pos, moves, 1).best[0];
    for (let depth = 2; depth <= 12; depth++) {
      try { best = root(pos, moves, depth, best).best[0]; } catch (e) { if (e instanceof OutOfTime) break; throw e; }
    }
    return uci(best);
  }
  const { root, scored } = searcher(seen, Infinity, now);
  if (level === 'easy') {
    if (random() < 0.3) {
      const all = scored(pos, moves, 1), top = Math.max(...all.map((x) => x.score));
      return uci(pick(all.filter((x) => x.score >= top - 250)).m);
    }
    return uci(pick(root(pos, moves, 2).best));
  }
  return uci(pick(root(pos, moves, 3).best));
}
