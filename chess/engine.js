// The rules of chess, with nothing on screen, so they can be tested by themselves.
// Squares are 0..63: a1 = 0, h1 = 7, a8 = 56 (rank * 8 + file). White pieces are 'PNBRQK', black 'pnbrqk'.
// A position: { board: (piece|null)[64], turn: 'w'|'b', castling: subset of 'KQkq', ep: square|null, half, full }.
// A move: { from, to, piece, captured?, promotion?: 'q'|'r'|'b'|'n', castle?: 'K'|'Q', ep?: true, double?: true }.
// Nothing here changes a position it is given.

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const fileOf = (s) => s & 7, rankOf = (s) => s >> 3;
const on = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
export const colourOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
export const name = (s) => 'abcdefgh'[fileOf(s)] + (rankOf(s) + 1);
const square = (n) => (/^[a-h][1-8]$/.test(n) ? (n.charCodeAt(1) - 49) * 8 + n.charCodeAt(0) - 97 : -1);

// What can be reached from each square: knight and king steps, and the rays of the sliders.
const steps = (list) => Array.from({ length: 64 }, (_, s) => list.map(([df, dr]) => on(fileOf(s) + df, rankOf(s) + dr)).filter((t) => t >= 0));
const KNIGHT = steps([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
const KING = steps([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]);
const ray = (df, dr) => Array.from({ length: 64 }, (_, s) => {
  const out = [];
  for (let f = fileOf(s) + df, r = rankOf(s) + dr; on(f, r) >= 0; f += df, r += dr) out.push(on(f, r));
  return out;
});
const STRAIGHT = [ray(1, 0), ray(-1, 0), ray(0, 1), ray(0, -1)];
const DIAGONAL = [ray(1, 1), ray(-1, 1), ray(1, -1), ray(-1, -1)];

export function fromFen(fen) {
  const [placing, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  const board = Array(64).fill(null), rows = placing.split('/');
  if (rows.length !== 8) throw new Error(`Not a position: ${fen}`);
  rows.forEach((row, i) => {
    let f = 0;
    for (const c of row) {
      if (/[1-8]/.test(c)) f += Number(c);
      else if (/[pnbrqkPNBRQK]/.test(c) && f < 8) board[(7 - i) * 8 + f++] = c;
      else throw new Error(`Not a position: ${fen}`);
    }
    if (f !== 8) throw new Error(`Not a position: ${fen}`);
  });
  return {
    board, turn: turn === 'b' ? 'b' : 'w', castling: castling === '-' || !castling ? '' : castling,
    ep: ep && ep !== '-' ? square(ep) : null, half: Number(half) || 0, full: Number(full) || 1,
  };
}

export function placing(board) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board[r * 8 + f];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p;
    }
    rows.push(empty ? row + empty : row);
  }
  return rows.join('/');
}

export const toFen = (pos) => `${placing(pos.board)} ${pos.turn} ${pos.castling || '-'} ${pos.ep === null ? '-' : name(pos.ep)} ${pos.half} ${pos.full}`;

// Is sq attacked by the side `by`?
export function attacked(pos, sq, by) { return attackedOn(pos.board, sq, by); }
function attackedOn(board, sq, by) {
  const w = by === 'w', f = fileOf(sq), r = rankOf(sq);
  const pawn = w ? 'P' : 'p', knight = w ? 'N' : 'n', king = w ? 'K' : 'k';
  const bishop = w ? 'B' : 'b', rook = w ? 'R' : 'r', queen = w ? 'Q' : 'q';
  const behind = w ? r - 1 : r + 1;
  if (board[on(f - 1, behind)] === pawn || board[on(f + 1, behind)] === pawn) return true;
  for (const t of KNIGHT[sq]) if (board[t] === knight) return true;
  for (const t of KING[sq]) if (board[t] === king) return true;
  for (const line of STRAIGHT) for (const t of line[sq]) { const p = board[t]; if (p) { if (p === rook || p === queen) return true; break; } }
  for (const line of DIAGONAL) for (const t of line[sq]) { const p = board[t]; if (p) { if (p === bishop || p === queen) return true; break; } }
  return false;
}

const kingOf = (board, side) => board.indexOf(side === 'w' ? 'K' : 'k');
export const inCheck = (pos) => attackedOn(pos.board, kingOf(pos.board, pos.turn), pos.turn === 'w' ? 'b' : 'w');

function pseudoMoves(pos) {
  const { board, turn } = pos, out = [], foe = turn === 'w' ? 'b' : 'w';
  const mine = (p) => p && colourOf(p) === turn, theirs = (p) => p && colourOf(p) !== turn;
  const add = (from, to, more) => { const m = { from, to, piece: board[from] }; if (board[to]) m.captured = board[to]; out.push(more ? Object.assign(m, more) : m); };
  const slide = (s, lines) => { for (const line of lines) for (const t of line[s]) { if (mine(board[t])) break; add(s, t); if (board[t]) break; } };
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!mine(p)) continue;
    const kind = p.toLowerCase();
    if (kind === 'p') {
      const up = turn === 'w' ? 1 : -1, f = fileOf(s), r = rankOf(s), last = turn === 'w' ? 7 : 0;
      const push = (to, more) => {
        if (rankOf(to) === last) for (const promotion of ['q', 'r', 'b', 'n']) add(s, to, { ...more, promotion });
        else add(s, to, more);
      };
      const one = on(f, r + up);
      if (one >= 0 && !board[one]) {
        push(one);
        const two = on(f, r + 2 * up);
        if (r === (turn === 'w' ? 1 : 6) && !board[two]) add(s, two, { double: true });
      }
      for (const df of [-1, 1]) {
        const t = on(f + df, r + up);
        if (t < 0) continue;
        if (theirs(board[t])) push(t);
        else if (t === pos.ep) out.push({ from: s, to: t, piece: p, captured: turn === 'w' ? 'p' : 'P', ep: true });
      }
    } else if (kind === 'n') { for (const t of KNIGHT[s]) if (!mine(board[t])) add(s, t); }
    else if (kind === 'b') slide(s, DIAGONAL);
    else if (kind === 'r') slide(s, STRAIGHT);
    else if (kind === 'q') { slide(s, STRAIGHT); slide(s, DIAGONAL); }
    else {
      for (const t of KING[s]) if (!mine(board[t])) add(s, t);
      const home = turn === 'w' ? 4 : 60, [k, q] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
      if (s === home && !attackedOn(board, home, foe)) {
        if (pos.castling.includes(k) && !board[home + 1] && !board[home + 2] && !attackedOn(board, home + 1, foe) && !attackedOn(board, home + 2, foe)) out.push({ from: s, to: home + 2, piece: p, castle: 'K' });
        if (pos.castling.includes(q) && !board[home - 1] && !board[home - 2] && !board[home - 3] && !attackedOn(board, home - 1, foe) && !attackedOn(board, home - 2, foe)) out.push({ from: s, to: home - 2, piece: p, castle: 'Q' });
      }
    }
  }
  return out;
}

// Puts the pieces of a move on a board, in place.
function put(board, m) {
  board[m.to] = m.promotion ? (colourOf(m.piece) === 'w' ? m.promotion.toUpperCase() : m.promotion) : m.piece;
  board[m.from] = null;
  if (m.ep) board[m.to + (colourOf(m.piece) === 'w' ? -8 : 8)] = null;
  if (m.castle === 'K') { board[m.from + 1] = board[m.from + 3]; board[m.from + 3] = null; }
  if (m.castle === 'Q') { board[m.from - 1] = board[m.from - 4]; board[m.from - 4] = null; }
}

export function legalMoves(pos) {
  const foe = pos.turn === 'w' ? 'b' : 'w', board = pos.board.slice(), king = kingOf(board, pos.turn);
  return pseudoMoves(pos).filter((m) => {
    const before = board.slice();
    put(board, m);
    const safe = !attackedOn(board, m.piece.toLowerCase() === 'k' ? m.to : king, foe);
    for (let i = 0; i < 64; i++) board[i] = before[i];
    return safe;
  });
}

const CORNER = { 0: 'Q', 7: 'K', 4: 'KQ', 56: 'q', 63: 'k', 60: 'kq' };
export function play(pos, m) {
  const board = pos.board.slice();
  put(board, m);
  let castling = pos.castling;
  for (const s of [m.from, m.to]) if (CORNER[s]) castling = [...castling].filter((c) => !CORNER[s].includes(c)).join('');
  const pawn = m.piece.toLowerCase() === 'p';
  return {
    board, turn: pos.turn === 'w' ? 'b' : 'w', castling,
    ep: m.double ? (m.from + m.to) / 2 : null,
    half: pawn || m.captured ? 0 : pos.half + 1,
    full: pos.turn === 'b' ? pos.full + 1 : pos.full,
  };
}

export const uci = (m) => name(m.from) + name(m.to) + (m.promotion ?? '');
export function fromUci(pos, s) { return (typeof s === 'string' && legalMoves(pos).find((m) => uci(m) === s)) || null; }

export function perft(pos, depth) {
  const moves = legalMoves(pos);
  if (depth <= 1) return depth === 1 ? moves.length : 1;
  let n = 0;
  for (const m of moves) n += perft(play(pos, m), depth - 1);
  return n;
}

// What makes two positions the same for repetition: the pieces, who moves, castling, and en passant
// only when it can really be played.
export function key(pos) {
  const ep = pos.ep !== null && legalMoves(pos).some((m) => m.ep) ? name(pos.ep) : '-';
  return `${placing(pos.board)} ${pos.turn} ${pos.castling || '-'} ${ep}`;
}

function tooFew(board) {
  const rest = [];
  for (let s = 0; s < 64; s++) { const p = board[s]; if (p && p.toLowerCase() !== 'k') rest.push([p.toLowerCase(), s]); }
  if (rest.some(([k]) => k === 'p' || k === 'r' || k === 'q')) return false;
  if (rest.length <= 1) return true;
  if (rest.some(([k]) => k === 'n')) return false;
  const shade = (s) => (fileOf(s) + rankOf(s)) % 2;
  return rest.every(([, s]) => shade(s) === shade(rest[0][1]));
}

// keys: the key of every position so far, this one included. null while the game goes on.
export function outcome(pos, keys) {
  if (!legalMoves(pos).length) return inCheck(pos) ? { winner: pos.turn === 'w' ? 'b' : 'w', why: 'checkmate' } : { winner: null, why: 'stalemate' };
  const now = keys[keys.length - 1] ?? key(pos);
  if (keys.filter((k) => k === now).length >= 3) return { winner: null, why: 'repetition' };
  if (pos.half >= 100) return { winner: null, why: 'fifty' };
  if (tooFew(pos.board)) return { winner: null, why: 'material' };
  return null;
}

// The move as people write it: Nf3, exd5, O-O, e8=Q, Qh4#.
export function san(pos, m) {
  let out;
  if (m.castle) out = m.castle === 'K' ? 'O-O' : 'O-O-O';
  else {
    const kind = m.piece.toUpperCase(), x = m.captured ? 'x' : '';
    if (kind === 'P') out = (x ? 'abcdefgh'[fileOf(m.from)] + x : '') + name(m.to) + (m.promotion ? `=${m.promotion.toUpperCase()}` : '');
    else {
      const others = legalMoves(pos).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let which = '';
      if (others.length) {
        if (!others.some((o) => fileOf(o.from) === fileOf(m.from))) which = 'abcdefgh'[fileOf(m.from)];
        else if (!others.some((o) => rankOf(o.from) === rankOf(m.from))) which = String(rankOf(m.from) + 1);
        else which = name(m.from);
      }
      out = kind + which + x + name(m.to);
    }
  }
  const after = play(pos, m);
  return inCheck(after) ? out + (legalMoves(after).length ? '+' : '#') : out;
}
