// Chess at the office's board-game table: against an agent or a coworker. The rules are in engine.js,
// the agent in search.js (in a Worker, thinker.js), the match and its save in match.js.
import { connect } from '../shared/office.js';
import { makeHud, make, isYou, turnOf } from '../shared/hud.js';
import { makeStage } from '../shared/stage.js';
import { setMuted, sounds, wake } from '../billiards/sound.js';
import { toFen, fromUci, uci, san, inCheck, legalMoves } from './engine.js';
import { choose } from './search.js';
import { newMatch, rematch, stateOf, move, canUndo, undo, resign, restore } from './match.js';
import { makePieces, centre } from './pieces.js';
import { steps } from './howto.js';
import { squareFor, sideOf } from './input.js';
import Thinker from './thinker.js?worker&inline';
import kit from './assets/room.glb?url';
import './style.css';

const SAVE = 1; // the shape of what is saved
const THINK = 1.0, READ = 0.7, LEAN = 0.45; // seconds: the agent thinks at least, the banner is read, the agent leans in
const LIFT = 0.025; // a click this high above the board is on a piece's body
const WHY = {
  checkmate: 'Checkmate.', stalemate: 'Stalemate.', repetition: 'The same position three times.',
  fifty: 'Fifty moves without a capture or a pawn move.', material: 'Not enough pieces left to mate.',
};
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
const PROMOTE = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']];

const STAGE = {
  kit, piece: 'gametable', height: 0.772, size: [0.62, 0.56],
  places: { rival: [0, -0.9], seats: [[1.15, -0.6], [-1.15, -0.6], [1.25, 0.45], [-1.25, 0.45]] },
  seat(side, tall) {
    const s = side === 0 ? 1 : -1;
    return tall ? { eye: [0, 1.0, 0.78 * s], at: [0, 0, 0.04 * s], fov: 50 } : { eye: [0, 0.76, 0.74 * s], at: [0, 0, -0.035 * s], fov: 44 };
  },
  spin: (side) => (side === 0 ? 0 : Math.PI),
};

const office = connect(start);

async function start({ opponent, watchers, save, look: sent }) {
  const stage = await makeStage({ ...STAGE, opponent, watchers, sent }), { canvas, people } = stage;
  const pieces = makePieces(stage);
  const old = save?.v === SAVE ? save : {};
  let view = old.view === 'top' ? 'top' : 'table', muted = !!old.muted, seen = !!old.seen;
  let last = { against: 'agent', level: 'normal', names: ['Player 1', 'Player 2'], side: 'random', ...old.last };
  let match = null, state = null, names = [], playing = false, paused = true;
  let mode = 'pick'; // pick, promote, slide, think, lean, over
  let picked = null, targets = [], cursor = null, dragging = false, promo = null;
  let told = null, waited = 0, wait = 0, asked = 0, plan = null, thinker = null, side = 0, resignArmed = 0;

  const hud = makeHud({
    title: 'Chess', steps: steps(), agent: opponent, sides: true,
    on: {
      view: look, menu,
      again() { playing = true; open(rematch(match)); canvas.focus(); },
      help() { pause(); hud.help(proceed); },
      proceed() { learn(proceed); },
      play(choice) { last = choice; learn(() => { playing = true; open(newMatch({ ...choice, names: namesOf(choice) })); proceed(); }); },
      mute() { muted = !muted; setMuted(muted); hud.muted(muted); keep(); },
    },
  });
  const namesOf = (c) => (c.against === 'two' ? c.names : ['You', opponent.name]);

  // Two buttons of chess's own, beside the shared ones.
  const footer = document.querySelector('#hud footer');
  const resignButton = make('button', 'small wood', 'Resign'), undoButton = make('button', 'small wood', 'Undo');
  resignButton.id = 'resign'; undoButton.id = 'undo';
  footer.append(undoButton, resignButton);
  resignButton.addEventListener('click', () => {
    if (!playing || mode === 'over' || paused || state.outcome) return;
    if (performance.now() > resignArmed) { resignArmed = performance.now() + 3000; resignButton.textContent = 'Sure? Resign'; resignButton.classList.add('sure'); setTimeout(buttons, 3050); return; }
    resignArmed = 0;
    asked++; plan = null;
    match = resign(match, match.against === 'two' ? state.turn : 0);
    state = stateOf(match);
    over();
  });
  undoButton.addEventListener('click', () => {
    if (paused || !canUndo(match) || mode === 'slide' || mode === 'lean') return;
    asked++; plan = null; closePromote();
    match = undo(match); state = stateOf(match);
    pieces.set(state.pos, flip()); pieces.taken(state.taken, match.white);
    told = null; next(); canvas.focus();
  });
  function buttons() {
    const on = playing && !!match && mode !== 'over';
    resignButton.hidden = !on;
    if (performance.now() > resignArmed) { resignButton.textContent = 'Resign'; resignButton.classList.remove('sure'); }
    undoButton.hidden = !(on && canUndo(match));
  }

  const flip = () => match.against === 'agent' && match.white === 1; // black near you
  const colourOf = (player) => (player === match.white ? 'w' : 'b');
  const mine = () => match.against === 'two' || state.turn === 0;
  const free = () => mode === 'pick' && !paused && !stage.gliding() && playing;

  function look(v) { view = v; hud.view(v); closePromote(); keep(); stage.redraw(); canvas.focus(); }
  function pause() { paused = true; closePromote(); letGo(); hud.banner(0, ''); }
  function proceed() { paused = false; told = null; hud.closeSheets(); announce(); show(); stage.redraw(); canvas.focus(); }
  function menu() {
    if (mode === 'over') { playing = false; hud.end(null); }
    pause();
    hud.start({ ...last, ongoing: playing ? `${names.join(' – ')}${match.against === 'agent' ? `, ${match.level}` : ''}` : null });
    buttons();
  }
  function learn(then) { if (seen) then(); else hud.help(() => { seen = true; then(); keep(); }); }

  // Saved after each finished move; leaving while a piece slides goes back to before it.
  function keep() {
    const game = playing && match && mode !== 'over' && !state.outcome ? match : null;
    office.save({ v: SAVE, view, muted, seen, last, match: game });
  }

  function open(m) {
    resignArmed = 0;
    match = m; state = stateOf(match); names = match.names; told = null;
    asked++; plan = null; closePromote(); letGo();
    hud.end(null); hud.news('');
    hud.players(names, match.against === 'agent');
    pieces.set(state.pos, flip());
    pieces.taken(state.taken, match.white);
    if (state.outcome) { over(); return; }
    next();
  }

  function next() {
    letGo();
    if (state.outcome) { over(); return; }
    side = sideOf(match, state.turn);
    mode = mine() ? 'pick' : 'think';
    if (mode === 'think') ask();
    show(); keep(); announce(); buttons(); stage.redraw();
  }
  function announce() {
    if (paused || mode === 'over' || told === state.turn) return;
    told = state.turn;
    const check = inCheck(state.pos);
    hud.banner(state.turn, turnOf(names[state.turn]), check ? 'Check!' : '');
  }
  function show() {
    const over = !!state.outcome;
    hud.match(over ? null : state.turn, over ? 'Match over' : turnOf(names[state.turn]), [0, 1].map((p) => {
      const took = state.taken[p].map((k) => GLYPH[k]).join(''), colour = colourOf(p);
      return { items: [make('i', colour), make('span', 'took', took)], title: `${colour === 'w' ? 'White' : 'Black'}${state.taken[p].length ? `, has taken ${state.taken[p].length}` : ''}` };
    }));
    const king = state.pos.board.indexOf(state.pos.turn === 'w' ? 'K' : 'k');
    pieces.mark({
      picked, targets, cursor: mode === 'pick' && mine() ? cursor : null,
      last: state.last ? [state.last.from, state.last.to] : null, check: !over || state.outcome.why === 'checkmate' ? (inCheck(state.pos) ? king : null) : null,
    });
  }

  // ---- your move
  function letGo() { picked = null; targets = []; dragging = false; canvas.style.cursor = ''; }
  const ownAt = (sq) => { const p = state.pos.board[sq]; return p && (p === p.toUpperCase() ? 'w' : 'b') === state.pos.turn; };
  function pick(sq) {
    picked = sq;
    const moves = legalMoves(state.pos).filter((m) => m.from === sq);
    targets = [...new Map(moves.map((m) => [m.to, { sq: m.to, capture: !!m.captured }])).values()];
  }
  const squareUnder = (x, y) => squareFor({ high: pieces.squareAt(stage.under(x, y, LIFT)), floor: pieces.squareAt(stage.under(x, y)), board: state.pos.board, targets });
  // A press or Enter on a square: pick, move, or let go.
  function press(sq) {
    if (sq === null) { letGo(); return; }
    if (picked !== null && targets.some((t) => t.sq === sq)) { to(sq); return; }
    if (ownAt(sq) && sq !== picked) { pick(sq); sounds.hit(0.6); return; }
    letGo();
  }
  function to(sq) {
    const moves = legalMoves(state.pos).filter((m) => m.from === picked && m.to === sq);
    if (moves.length > 1) { openPromote(picked, sq, moves); return; }
    play(moves[0]);
  }

  function openPromote(from, sq, moves) {
    closePromote();
    mode = 'promote';
    promo = make('div', 'promote wood');
    promo.setAttribute('role', 'dialog');
    promo.setAttribute('aria-label', 'Promote to');
    for (const [k, label] of PROMOTE) {
      const b = make('button', '', label);
      b.addEventListener('click', () => { const m = moves.find((x) => x.promotion === k); closePromote(); play(m); });
      promo.append(b);
    }
    document.getElementById('hud').append(promo);
    const [x, y] = pieces.screenOf(sq, 0.08), w = promo.offsetWidth, h = promo.offsetHeight;
    promo.style.left = `${Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, x))}px`;
    promo.style.top = `${Math.max(h + 6, Math.min(innerHeight - 6, y))}px`;
    promo.querySelector('button').focus();
    picked = from; targets = [{ sq, capture: false }];
    show();
  }
  function closePromote() {
    if (!promo) return;
    promo.remove(); promo = null;
    if (mode === 'promote') { mode = 'pick'; letGo(); show(); }
  }

  // ---- a move, by anyone
  function play(m) {
    const before = state.pos, name = san(before, m), by = state.turn;
    match = move(match, uci(m));
    state = stateOf(match);
    letGo();
    pieces.move(before, m, state.pos);
    if (m.captured) sounds.hit(2.4); else sounds.cue(0.35);
    hud.news(`${names[by]}: ${name}`);
    mode = 'slide';
    buttons(); show();
  }
  function settled() {
    pieces.taken(state.taken, match.white);
    if (inCheck(state.pos) && !state.outcome) sounds.pot();
    next();
  }
  function over() {
    mode = 'over'; asked++; plan = null; closePromote(); letGo();
    const { winner, why } = state.outcome;
    const lines = winner === null ? ['Draw', WHY[why]] : [isYou(names[winner]) ? 'You win!' : `${names[winner]} wins`, why === 'resigned' ? `${isYou(names[1 - winner]) ? 'You' : names[1 - winner]} resigned.` : WHY[why]];
    if (winner !== null) {
      people.react('cheer', match.against === 'agent' && winner === 0 ? 'sad' : 'cheer');
      sounds.clap(people.watching(), 4);
      if (match.against === 'agent') office.result(winner === 0);
    }
    hud.news('');
    hud.end(lines);
    show(); keep(); buttons(); stage.redraw();
  }

  // ---- the agent
  function ask() {
    const id = ++asked;
    plan = null; waited = 0; wait = THINK + (told !== state.turn ? READ : 0);
    const answer = (u) => { if (id === asked) plan = u; };
    const here = (why) => { console.warn('The agent thinks inside the game:', why); thinker = false; setTimeout(() => answer(choose(state.pos, state.keys, 'easy'))); };
    if (thinker === false) { here('no worker'); return; }
    try {
      thinker ??= new Thinker();
      thinker.onmessage = ({ data }) => { if (data.id === asked) answer(data.move); };
      thinker.onerror = (e) => { e.preventDefault?.(); here(e.message); };
      thinker.postMessage({ id, fen: toFen(state.pos), keys: state.keys, level: match.level });
    } catch (e) { here(e); }
  }
  function agent(dt) {
    waited += dt;
    if (mode === 'think' && plan && waited >= wait) {
      if (!fromUci(state.pos, plan)) { plan = choose(state.pos, state.keys, 'easy'); }
      people.react('none', 'flick');
      mode = 'lean'; waited = 0;
    }
    if (mode === 'lean' && waited >= LEAN) play(fromUci(state.pos, plan));
  }

  // ---- pointer and keys
  canvas.addEventListener('pointerdown', (e) => {
    wake();
    if (mode === 'promote') { closePromote(); return; } // a press beside the choice: the pawn stays
    if (e.button === 2) { if (mode === 'pick') { letGo(); show(); } return; }
    if (!free() || e.button !== 0 || !mine()) return;
    const sq = squareUnder(e.clientX, e.clientY);
    const was = picked;
    press(sq);
    if (mode === 'pick' && picked !== null && picked === sq && was !== sq) { dragging = true; canvas.setPointerCapture(e.pointerId); }
    cursor = null;
    show();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!free() || !mine()) return;
    const sq = squareUnder(e.clientX, e.clientY);
    canvas.style.cursor = sq !== null && (ownAt(sq) || targets.some((t) => t.sq === sq)) ? 'pointer' : '';
    if (dragging) { const c = targets.some((t) => t.sq === sq) ? sq : null; if (c !== cursor) { cursor = c; show(); } }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false; cursor = null;
    if (!free()) return;
    const sq = squareUnder(e.clientX, e.clientY);
    if (sq !== picked && targets.some((t) => t.sq === sq)) to(sq);
    show();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', closePromote);
  addEventListener('keydown', (e) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 'v' && !e.repeat) { look(view === 'top' ? 'table' : 'top'); return; }
    const dx = (e.key === 'ArrowRight') - (e.key === 'ArrowLeft'), dy = (e.key === 'ArrowUp') - (e.key === 'ArrowDown');
    if ((dx || dy || e.key === 'Enter') && promo) return; // the buttons have the keys
    if (!free() || !mine()) return;
    if (dx || dy) {
      e.preventDefault();
      const away = flip() || side === 1 ? -1 : 1; // the far side is up on screen
      const king = state.pos.board.indexOf(state.pos.turn === 'w' ? 'K' : 'k');
      const at = cursor ?? picked ?? king, f = Math.max(0, Math.min(7, (at & 7) + dx * away)), r = Math.max(0, Math.min(7, (at >> 3) + dy * away));
      cursor = r * 8 + f; show();
    }
    if (e.key === 'Enter' && cursor !== null) { e.preventDefault(); press(cursor); show(); }
  });

  hud.view(view); hud.muted(muted); setMuted(muted);
  const kept = restore(old.match);
  if (kept && !stateOf(kept).outcome) { playing = true; last = { ...last, against: kept.against, level: kept.level, side: kept.side }; open(kept); }
  else { open(newMatch({ ...last, names: namesOf(last) })); playing = false; }
  document.getElementById('loading').remove();
  menu();

  stage.run((dt) => {
    if (!paused && (mode === 'think' || mode === 'lean')) agent(dt);
    const moving = pieces.update(dt);
    if (mode === 'slide' && !moving) settled();
    const at = picked !== null ? centre(picked) : { x: 0, z: 0 };
    return { view, player: side, look: flip() ? { x: -at.x, z: -at.z } : at, near: null };
  });

  // for the browser checks, not in the built game
  if (import.meta.env.DEV) {
    window.game = {
      stage, state: () => ({ mode, paused, playing, view, side, picked, targets, match, outcome: state.outcome, fen: toFen(state.pos), ...stage.info() }),
      play: (u) => play(fromUci(state.pos, u)),
      screenOf: (sq) => pieces.screenOf(sq, 0),
    };
  }
}
