# Chess Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chess against an agent (easy, normal, hard) or a coworker, in 3D at the office's board-game table, downloadable like the other games.

**Architecture:** A pure chess engine and a pure match model (no DOM, tested in Node) under the 3D game. The game uses `shared/stage.js` (room, people, cameras, the table from the office kit), `shared/hud.js` (plates, banner, sheets) and `shared/office.js`, but has its own loop in `chess/main.js` instead of `shared/match.js`. The agent thinks in a Web Worker. The office gets an 8×8 board on its board-game table, and an entry in its games list.

**Tech Stack:** JavaScript modules, three.js 0.187, Vite 8 (`?worker&inline`, `?url`), `node --test`; Blender (`blender/office_template.py`) in the office repo.

**Spec:** `multica-office-games/chess/docs/design.md`

## Global Constraints
- Two repos, side by side: `multica-office` (branch `chess`, from `master`) and `multica-office-games` (branch `chess`, already made, holds the spec).
- Words on screen in English, like the other games.
- No new dependencies. No Stockfish, no chess library.
- No clock, no PGN/FEN import or export for the player (FEN is used inside the code and the tests only), no variants.
- `shared/match.js` is not changed.
- Full FIDE rules; draws by threefold repetition and by 50 moves are automatic.
- Wins and losses go to the office only against an agent; a draw sends no `result`.
- Undo only against an agent on easy: it takes back your last move and the agent's answer.
- The agent "thinks" at least about a second; hard thinks at most about 2 seconds.
- `src/games.js` gets `chess` without a `url`; the public release waits for the owner.
- Board: 8×8 squares of 0.06 m on the 0.52 m cream plate. The office's pieces are named `loose`, so the game drops them.

## Review Focus
1. Closing the window while the agent thinks or a piece slides: on reopening, the match is at the last finished move and the agent thinks again. (Task 7, Step 6)
2. Clicks and keys during the agent's turn, a sliding piece or a gliding camera are ignored, never half-applied. (Task 7, Step 6)
3. The promotion choice open while the view changes, the menu opens or the window resizes: it closes and the pawn stays where it was. (Task 7, Step 6)
4. A phone-sized window (390×844) in the top view: every square can be tapped and the promotion choice fits on screen. (Task 8, Step 4)
5. Coworker mode: the views turn to the side to move, the names on the banner are right, and "Play again" swaps colours. (Task 8, Step 4)

## Coordinates (used by Tasks 1, 6, 7)
- Squares are numbered `0..63`, `a1 = 0`, `h1 = 7`, `a8 = 56`: `sq = rank * 8 + file`, both from 0.
- In the game (three.js, y up), on the board group: `x = (file - 3.5) * 0.06`, `z = (3.5 - rank) * 0.06`. So white is on +z, at the near side, side `0`.
- In Blender (z up, y = -three.js z): the same square is at `x = (file - 3.5) * 0.06`, `y = (rank - 3.5) * 0.06`.
- "Side 0" is the near side (+z) and "side 1" the far side. The board group turns by π when black is on side 0. The cameras always take a side, never a colour.

---

### Task 1: The office: a chess board on the board-game table

Repo `multica-office`, branch `chess` from `master` (`git switch -c chess master`). Leave the uncommitted `.claude/launch.json` alone.

**Files:**
- Modify: `blender/office_template.py` (`game_table`)
- Modify: `src/games.js`
- Regenerated: `public/models/office-kit.glb`, the furniture picture in `public/ui/`

**Interfaces:**
- Produces: kit node `mod_gametable` with the 64 squares, a border, the die and 32 piece nodes named `loose` (via `name="loose"`), white on Blender −y. The playing surface is the top of the squares; write its height in a comment as `# chess surface: <metres>`, Task 6 uses it as `height`.

- [ ] **Step 1: Write the failing test** in `tests/games.test.js`

```js
test('chess is listed at the board-game table, not yet downloadable', () => {
  const chess = GAMES.find((g) => g.id === 'chess');
  assert.equal(chess.furniture, 'gametable');
  assert.equal(chess.url, undefined);
});
```

- [ ] **Step 2: Run it:** `npm test` → FAIL (`chess` is undefined).
- [ ] **Step 3: Add to `src/games.js`**, after `pingpong`: `{ id: 'chess', name: 'Chess', about: 'Chess against one of your agents or a coworker.', furniture: 'gametable' }`.
- [ ] **Step 4: Run** `npm test` → PASS (also the existing check that every listed game is complete and its furniture exists).
- [ ] **Step 5: Change `game_table`.** Replace the 4×4 squares and the six draughts with:
  - the cream plate stays (0.52 m); dark squares (`WOOD_D`) of 0.06 m at the coordinates above, light squares are the plate itself; a thin `WOOD_D` border just outside the 0.48 m of squares.
  - 32 pieces from `lathe(...)` (one profile per kind: pawn, rook, knight as a block with a slanted head made of two boxes on a lathe base, bishop, queen, king with a small cross), white in `CREAM`, black in `IRON`, each `name="loose"`, in the starting position. Pawn about 0.035 m high, king about 0.075 m.
  - the die stays, moved off the board if it overlaps.
- [ ] **Step 6: Export and render:** `blender -b --factory-startup -P blender/export_web.py`, then `blender -b --factory-startup -P blender/render_ui.py`. Expected: both finish without a Python error.
- [ ] **Step 7: Check:** `npm test` → PASS. `npm run dev`: the lounge's board-game table shows a full chess set, idle agents still sit there, and clicking the table offers Chess as "Development" when `GAMES_DIR` is set (it will fail to start until Task 6, that is fine).
- [ ] **Step 8: Commit** `git add -- blender/office_template.py src/games.js tests/games.test.js public/models/office-kit.glb public/ui` and `git commit -m "The board-game table gets a chess set, and Chess is listed while it is being made"`.

---

### Task 2: Engine: positions and legal moves

Repo `multica-office-games`, branch `chess`, for all the following tasks.

**Files:**
- Create: `chess/engine.js`
- Test: `chess/tests/engine.test.js`

**Interfaces:**
- Produces, all pure, nothing mutated:
  - `START: string`, the starting FEN.
  - `fromFen(fen: string) -> Position`, `toFen(pos) -> string`.
    `Position = { board: (string|null)[64], turn: 'w'|'b', castling: string /* subset of 'KQkq', '' for none */, ep: number|null, half: number, full: number }`. Pieces are `'PNBRQK'` (white) and `'pnbrqk'`.
  - `legalMoves(pos) -> Move[]`. `Move = { from, to, piece, captured?: string, promotion?: 'q'|'r'|'b'|'n', castle?: 'K'|'Q', ep?: true, double?: true }`. A pawn reaching the last rank gives four moves, one per promotion.
  - `play(pos, move) -> Position`.
  - `inCheck(pos) -> boolean` (the side to move).
  - `attacked(pos, sq, by: 'w'|'b') -> boolean`.
  - `uci(move) -> string` (`'e2e4'`, `'e7e8q'`), `fromUci(pos, s) -> Move|null` (only legal moves).
  - `perft(pos, depth) -> number`.

- [ ] **Step 1: Write the failing tests**

```js
const PERFT = [
  [START, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
for (const [fen, counts] of PERFT) test(`perft ${fen}`, () => {
  counts.forEach((n, i) => assert.equal(perft(fromFen(fen), i + 1), n));
});
test('FEN round trip', () => { for (const [fen] of PERFT) assert.equal(toFen(fromFen(fen)), fen); });
test('no castling through an attacked square', () => {
  const ms = legalMoves(fromFen('5r2/8/8/8/8/8/8/R3K2R w KQ - 0 1')).map(uci);
  assert.ok(!ms.includes('e1g1')); assert.ok(ms.includes('e1c1'));
});
test('en passant only right after the double step', () => {
  let p = fromFen('4k3/4p3/8/3P4/8/8/8/4K3 b - - 0 1');
  p = play(p, fromUci(p, 'e7e5')); // white's d5 may take on e6 now, and only now
  assert.ok(fromUci(p, 'd5e6')?.ep);
  p = play(p, fromUci(p, 'e1e2')); p = play(p, fromUci(p, 'e8e7'));
  assert.equal(fromUci(p, 'd5e6'), null);
});
test('promotion gives four moves', () => {
  const ms = legalMoves(fromFen('8/4P3/8/8/8/k7/8/4K3 w - - 0 1')).filter((m) => m.from === 52 && m.to === 60);
  assert.deepEqual(ms.map((m) => m.promotion).sort(), ['b', 'n', 'q', 'r']);
});
```

- [ ] **Step 2: Run** `node --test chess/tests/engine.test.js` → FAIL (no module).
- [ ] **Step 3: Implement** in `chess/engine.js`: pseudo-legal generation per piece, then keep a move only if after `play` the mover's king is not `attacked`. Castling checks the king's square, the square crossed and the target are not attacked, and the squares between are empty. `play` updates castling rights when a king or rook moves or a rook is captured on its corner, sets `ep` after a double step, resets `half` on a pawn move or capture, and increases `full` after black.
- [ ] **Step 4: Run** the tests → PASS. Perft depth 4 of the start must finish within a few seconds; if not, make generation faster before going on (no copying of the 64 squares per pseudo move check beyond one `play`).
- [ ] **Step 5: Commit** `git add -- chess/engine.js chess/tests/engine.test.js && git commit -m "Chess: positions and legal moves" -- chess/engine.js chess/tests/engine.test.js`

---

### Task 3: Engine: game end and move names

**Files:**
- Modify: `chess/engine.js`
- Test: `chess/tests/engine.test.js`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `key(pos) -> string`: board, turn, castling, and the en passant square only when a legal en passant capture exists.
  - `outcome(pos, keys: string[]) -> null | { winner: 'w'|'b'|null, why: 'checkmate'|'stalemate'|'repetition'|'fifty'|'material' }`. `keys` holds the key of every position so far, the current one included. Checkmate and stalemate come before the draws; `fifty` when `half >= 100` and not checkmate.
  - `san(pos, move) -> string`: `Nf3`, `exd5`, `O-O`, `O-O-O`, `e8=Q`, disambiguation by file, then rank, then both; `+` for check, `#` for mate.

- [ ] **Step 1: Write the failing tests**

```js
const line = (fen, moves) => { let p = fromFen(fen); const keys = [key(p)]; for (const m of moves) { p = play(p, fromUci(p, m)); keys.push(key(p)); } return { p, keys }; };
test('checkmate', () => { const { p, keys } = line(START, ['f2f3', 'e7e5', 'g2g4', 'd8h4']); assert.deepEqual(outcome(p, keys), { winner: 'b', why: 'checkmate' }); });
test('stalemate', () => { const p = fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); assert.deepEqual(outcome(p, [key(p)]), { winner: null, why: 'stalemate' }); });
test('threefold repetition', () => {
  const { p, keys } = line(START, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.equal(outcome(p, keys).why, 'repetition');
  assert.equal(outcome(p, keys.slice(0, -4).concat(keys.slice(-1))), null);
});
test('fifty moves', () => { const { p, keys } = line('8/8/8/4k3/8/8/4K3/4R3 w - - 99 80', ['e1a1']); assert.equal(outcome(p, keys).why, 'fifty'); });
test('not enough to mate', () => {
  for (const fen of ['8/8/8/4k3/8/8/4K3/8 w - - 0 1', '8/8/8/4k3/8/8/4K1B1/8 w - - 0 1', '8/8/8/4k3/8/8/4K1N1/8 w - - 0 1', '8/8/8/4k3/2b5/8/4K1B1/8 w - - 0 1'])
    assert.equal(outcome(fromFen(fen), [key(fromFen(fen))])?.why, 'material', fen);
  const bishops = fromFen('8/8/8/4k3/3b4/8/4K1B1/8 w - - 0 1');
  assert.equal(outcome(bishops, [key(bishops)]), null);
});
test('a double step without a capture does not change the key', () => {
  const a = line(START, ['e2e4']).p; assert.equal(key(a).split(' ')[3], '-');
});
test('move names', () => {
  const p = fromFen(START);
  assert.equal(san(p, fromUci(p, 'g1f3')), 'Nf3');
  const mate = line(START, ['f2f3', 'e7e5', 'g2g4']).p; assert.equal(san(mate, fromUci(mate, 'd8h4')), 'Qh4#');
  const two = fromFen('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(san(two, fromUci(two, 'e1g1')), 'O-O');
  assert.equal(san(two, fromUci(two, 'a1d1')), 'Rad1');
  const up = fromFen('8/4P3/8/8/8/k7/8/4K3 w - - 0 1');
  assert.equal(san(up, fromUci(up, 'e7e8q')), 'e8=Q');
});
```

- [ ] **Step 2: Run** `node --test chess/tests/engine.test.js` → the new tests FAIL.
- [ ] **Step 3: Implement** `key`, `outcome`, `san` in `chess/engine.js`. "Not enough to mate": only kings; king and one bishop or knight against a lone king; or only kings and bishops, all bishops on squares of one colour.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "Chess: game end and move names" -- chess/engine.js chess/tests/engine.test.js`

---

### Task 4: The agent: search and the Worker

**Files:**
- Create: `chess/search.js`, `chess/thinker.js`
- Test: `chess/tests/search.test.js`

**Interfaces:**
- Consumes: Tasks 2 and 3.
- Produces:
  - `choose(pos, keys, level: 'easy'|'normal'|'hard', { random = Math.random, now = () => performance.now() } = {}) -> string` (a UCI move, always legal).
  - `chess/thinker.js`: `onmessage = ({ data: { id, fen, keys, level } }) => postMessage({ id, move: choose(fromFen(fen), keys, level) })`, like `karambol/thinker.js`.
- Search (values are the builder's to tune, the levels' feel is fixed):
  - Negamax alpha-beta, iterative deepening, capture-only search at the leaves, captures ordered most valuable victim first. Piece values P 100, N 320, B 330, R 500, Q 900, plus simple square tables. Mate is `100000 - ply`.
  - A position whose key is already in `keys` or earlier in the search line scores 0.
  - **Every level** plays a mate in one when there is one.
  - **Easy:** with chance 0.3 a random move among those within 250 centipawns of the best at depth 1; otherwise the best at depth 2.
  - **Normal:** depth 3; equal best moves picked at random.
  - **Hard:** deeper and deeper until 2000 ms have passed (or depth 12); the best move of the last finished depth.

- [ ] **Step 1: Write the failing tests**

```js
const MATES = ['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'];
for (const level of ['easy', 'normal', 'hard']) {
  test(`${level} plays mate in one`, () => {
    for (const fen of MATES) { const p = fromFen(fen); const m = fromUci(p, choose(p, [key(p)], level, { random: () => 0 })); assert.equal(outcome(play(p, m), [key(play(p, m))])?.why, 'checkmate'); }
  });
  test(`${level} only plays legal moves`, () => {
    let p = fromFen(START); const keys = [key(p)], r = seeded(7);
    for (let i = 0; i < 30 && !outcome(p, keys); i++) { const m = fromUci(p, choose(p, keys, level === 'hard' ? 'normal' : level, { random: r })); assert.ok(m); p = play(p, m); keys.push(key(p)); }
  });
}
test('normal takes a free queen', () => {
  const p = fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
  assert.equal(choose(p, [key(p)], 'normal'), 'd1d5');
});
test('hard stops in about two seconds', () => {
  const p = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  const t = performance.now(); choose(p, [key(p)], 'hard'); assert.ok(performance.now() - t < 2600);
});
```

(`seeded(n)` is a small seeded random in the test file.)

- [ ] **Step 2: Run** `node --test chess/tests/search.test.js` → FAIL.
- [ ] **Step 3: Implement** `choose` in `chess/search.js` and `chess/thinker.js`. Check the clock every 1024 nodes and stop the current depth when out of time.
- [ ] **Step 4: Run** `npm test` → PASS (all games' tests).
- [ ] **Step 5: Commit** `git add -- chess/search.js chess/thinker.js chess/tests/search.test.js && git commit -m "Chess: the agent, easy, normal and hard" -- chess/search.js chess/thinker.js chess/tests/search.test.js`

---

### Task 5: The match, and what is saved

**Files:**
- Create: `chess/match.js`
- Test: `chess/tests/match.test.js`

**Interfaces:**
- Consumes: Tasks 2 and 3.
- Produces (pure; `Match` is plain JSON, so it is also what is saved):
  - `newMatch({ against: 'agent'|'two', level, names: [string, string], side: 'random'|'white'|'black', random = Math.random }) -> Match`.
    `Match = { against, level, names, white: 0|1 /* which player is white */, moves: string[] /* UCI */, resigned: null|0|1 }`. Player 0 is "You" (or Player 1), player 1 the agent (or Player 2). For `'two'` the side is ignored and player 0 is white.
  - `rematch(match, random) -> Match`: a fresh match with the same people; for `'two'` colours swap, against an agent the same `side` rule is used again (Task 7 keeps the chosen `side` beside the match).
  - `stateOf(match) -> { pos, keys, last: Move|null, turn: 0|1 /* player to move */, outcome: null | { winner: null|0|1, why } , taken: [string[], string[]] /* pieces each player has captured */ }`. `why` adds `'resigned'`.
  - `move(match, uci) -> Match` (throws on an illegal move or a finished match).
  - `canUndo(match) -> boolean`: against the agent on easy, not finished, player 0 to move, and player 0 has made a move.
  - `undo(match) -> Match`: drops the agent's answer and your move (only your move if the agent has not answered yet).
  - `resign(match, player) -> Match`.
  - `restore(saved) -> Match|null`: null for anything that is not a well-formed match whose every move is legal.

- [ ] **Step 1: Write the failing tests**

```js
const two = () => newMatch({ against: 'two', level: 'normal', names: ['Ann', 'Bo'], side: 'random' });
const agent = (level = 'easy', side = 'white') => newMatch({ against: 'agent', level, names: ['You', 'Basil'], side });
test('colours', () => {
  assert.equal(agent('easy', 'black').white, 1);
  assert.equal(newMatch({ against: 'agent', level: 'easy', names: ['You', 'B'], side: 'random', random: () => 0.9 }).white, 1);
  assert.equal(two().white, 0); assert.equal(rematch(two()).white, 1);
});
test('turns follow the colours', () => { assert.equal(stateOf(agent('easy', 'black')).turn, 1); });
test('a finished match', () => {
  let m = two(); for (const u of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) m = move(m, u);
  assert.deepEqual(stateOf(m).outcome, { winner: 1, why: 'checkmate' });
  assert.throws(() => move(m, 'a2a3'));
});
test('captured pieces', () => { let m = two(); for (const u of ['e2e4', 'd7d5', 'e4d5']) m = move(m, u); assert.deepEqual(stateOf(m).taken, [['p'], []]); });
test('undo: only against the agent on easy, takes back both moves', () => {
  let m = move(move(agent(), 'e2e4'), 'e7e5');
  assert.ok(canUndo(m)); assert.deepEqual(undo(m).moves, []);
  assert.ok(!canUndo(move(move(agent('normal'), 'e2e4'), 'e7e5')));
  assert.ok(!canUndo(move(two(), 'e2e4')));
});
test('resign', () => { assert.deepEqual(stateOf(resign(two(), 0)).outcome, { winner: 1, why: 'resigned' }); });
test('restore keeps repetition and refuses bad saves', () => {
  let m = two(); for (const u of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) m = move(m, u);
  assert.equal(stateOf(restore(JSON.parse(JSON.stringify(m)))).outcome.why, 'repetition');
  for (const bad of [null, 1, {}, { ...two(), moves: ['e2e5'] }, { ...two(), white: 3 }, { ...two(), moves: 'e2e4' }]) assert.equal(restore(bad), null);
});
```

- [ ] **Step 2: Run** `node --test chess/tests/match.test.js` → FAIL.
- [ ] **Step 3: Implement** `chess/match.js` by replaying `moves` from `START` with the engine.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git add -- chess/match.js chess/tests/match.test.js && git commit -m "Chess: the match, undo, resign and the save" -- chess/match.js chess/tests/match.test.js`

---

### Task 6: The table on screen: board, pieces, the start sheet's colour

**Files:**
- Modify: `scripts/assets.mjs` (`WANTED.chess = ['gametable']`)
- Modify: `shared/hud.js` (optional colour choice)
- Create: `chess/index.html` (like `karambol/index.html`: title "Chess", canvas label "The chess table", "Setting the board…")
- Create: `chess/pieces.js`, `chess/main.js` (first part)
- Generated: `chess/assets/room.glb`

**Interfaces:**
- Consumes: Task 1 (the kit, `height`), Task 2 (`fromFen`, `START`).
- Produces:
  - `makeHud({ ..., sides: true })`: adds a fieldset "Your colour" with Random / White / Black (`name="side"`) inside the agent part of the start sheet, hidden for a coworker like the levels. `choice()` then also returns `side`, and `start({ ..., side })` sets it (default `'random'`). Without `sides` nothing changes for the other games.
  - `makePieces(stage) -> {`
    `set(pos, flip: boolean)`: all pieces in place at once; `flip` turns the board group by π (black on side 0).
    `move(before: Position, move: Move, after: Position)`: animates; a slide of 0.25 s, a knight hops (arc 0.04 m), the rook follows in castling, a capture fades out and lands beside the board, a promotion swaps the piece at the end.
    `update(dt) -> boolean` (true while something moves).
    `mark({ picked: sq|null, targets: [{ sq, capture }], last: [from, to]|null, check: sq|null, cursor: sq|null })`.
    `squareAt(point: { x, z }|null) -> sq|null` (board coordinates, flip included).
    `screenOf(sq) -> [x, y]` (via `stage.onScreen`, for the promotion choice).
    `taken(lists: [string[], string[]], white: 0|1)`: captured pieces beside the board, each on its owner's side, x = ±0.32 m.
    `}`
  - Pieces are three.js `LatheGeometry` shapes like the office's, in the office's cream and dark-iron colours, sizes as in Task 1.

- [ ] **Step 1: Assets:** add `chess: ['gametable']` to `WANTED` in `scripts/assets.mjs`; run `npm run assets` → prints `chess/assets/room.glb: … KB`.
- [ ] **Step 2: Colour choice in `shared/hud.js`** as above.
- [ ] **Step 3: `chess/pieces.js` and a first `chess/main.js`** that calls `connect`, `makeStage({ kit, height: <from Task 1>, size: [0.56, 0.56], places: { rival: [0, -0.95], seats: [[1.2, -0.7], [-1.2, -0.7], [1.3, 0.4], [-1.3, 0.4]] }, seat, spin: (side) => (side === 0 ? 0 : Math.PI) })` with `seat` like karambol's (tilted behind side 0 at +z, behind side 1 at −z), `makeHud({ title: 'Chess', steps: [], agent: opponent, sides: true, on })`, shows `set(fromFen(START), false)` and runs `stage.run`. People stand (the shared people cannot sit).
- [ ] **Step 4: Check in the browser:** `npm run dev`, open `http://localhost:5173/chess/index.html`: the room, the table with the board, 32 pieces in their places, white near; `V` or the Top button shows the board from above; the start sheet shows "Your colour" for the agent and hides it for a coworker. Open `karambol/index.html`: its start sheet has no colour choice.
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: Commit** `git add -- scripts/assets.mjs shared/hud.js chess/index.html chess/pieces.js chess/main.js chess/assets && git commit -m "Chess: the table, the board and the pieces" -- scripts/assets.mjs shared/hud.js chess/index.html chess/pieces.js chess/main.js chess/assets`

---

### Task 7: Playing a match

**Files:**
- Modify: `chess/main.js`
- Create: `chess/style.css` (the promotion choice, Resign and Undo buttons; looks of `billiards/style.css`)

**Interfaces:**
- Consumes: Tasks 3–6. Sounds from `billiards/sound.js` (`sounds.cue` for a move, `sounds.hit` with more force for a capture, `sounds.pot` for check, `sounds.clap` at the end; `wake`, `setMuted`).
- Behaviour, in `main.js`:
  - **Modes:** `pick` (your turn), `slide` (a piece moves), `think` (the agent), `promote` (the choice is open), `over`. Input only counts in `pick` and `promote`, and not while `stage.gliding()`.
  - **Picking:** pointer down on your piece → `picked`, targets lit; on a lit square → move; elsewhere or right-click → let go. Dragging a picked piece and letting go on a lit square moves too. Arrow keys move `cursor` (turned with the view), `Enter` picks and drops, `Escape` stays the office's.
  - **Promotion:** four buttons (Queen, Rook, Bishop, Knight) above the square (`screenOf`), kept inside the window. Changing view, opening the menu or resizing closes it; the pawn stays.
  - **The agent:** a Worker from `./thinker.js?worker&inline`, asked with `{ id, fen: toFen(pos), keys, level }`; an answer for an older `id` is dropped. It moves after `max(1.0 s, the answer)` plus 0.7 s when a banner is showing; then `people.react('none', 'flick')` and the move. If the Worker fails, `choose(pos, keys, 'easy')` on the page, once, with `console.warn`, as in `shared/match.js`.
  - **Cameras:** `frame()` returns `player` = the side whose view it is: against the agent your side; with a coworker the side of the player to move.
  - **Plates and banner:** `hud.players(names, against === 'agent')`; `hud.match(turn, turnOf(names[turn]) or 'Match over', shows)` with each side's colour and captured pieces; the banner says whose turn when it changes, `Check` when in check; `hud.news` shows the last move as `"<name>: <san>"`.
  - **End:** `hud.end([title, why])`: titles `You win!` / `<name> wins` / `Draw`; why: `Checkmate.`, `Stalemate.`, `The same position three times.`, `Fifty moves without a capture or a pawn move.`, `Not enough pieces left to mate.`, `<name> resigned.`. `office.result(won)` once, only against the agent and not on a draw. `people.react('cheer', …)` as in `shared/match.js`.
  - **Save** (`office.save`) after every finished move, view change, mute and start: `{ v: 1, view, muted, seen, last: { against, level, names, side }, match }`. On start: `restore(save.match)`; null → the start sheet. A saved match with the agent to move makes it think again.

- [ ] **Step 1: Picking and moving for two players** (`against: 'two'`). Check in the browser: a full short game (`f2f3 e7e5 g2g4 d8h4`) ends with "Ann" or "Bo wins", "Checkmate."; castling moves the rook; en passant removes the pawn; the view turns each move.
- [ ] **Step 2: Promotion.** Check with a played-out pawn: the choice appears, each of the four works, clicking elsewhere or changing view closes it and the pawn stays.
- [ ] **Step 3: The agent.** Check on each level: it waits about a second, leans, moves; on hard it moves within about 3 seconds in a busy middle game; the picture does not stutter while it thinks (the camera glide stays smooth).
- [ ] **Step 4: End, result, save.** Check: winning against the agent logs `to the office: { type: 'result', won: true }` once; a draw logs none; reloading in the middle restores the position and whose turn it is.
- [ ] **Step 5: Run** `npm test` → PASS.
- [ ] **Step 6: Review Focus checks**, each in the browser, each must pass:
  - reload while the agent thinks, and while a piece slides → the last finished move is there, and the agent thinks again when it is its turn;
  - clicking pieces and pressing `Enter` during the agent's turn, a slide and a camera glide → nothing happens;
  - promotion choice open, then `V`, Menu, and a window resize → it closes, the pawn has not moved, and it can be played again.
- [ ] **Step 7: Commit** `git commit -m "Chess: play against an agent or a coworker" -- chess/main.js chess/style.css`

---

### Task 8: Undo, resign, how to play, and the finish

**Files:**
- Modify: `chess/main.js`, `chess/style.css`
- Create: `chess/howto.js`
- Modify: `README.md` (one line on Chess, like Table Tennis)

**Interfaces:**
- Consumes: Task 5 (`canUndo`, `undo`, `resign`, `rematch`), Task 7.
- Produces: `steps() -> [{ title, art, text }]` in `chess/howto.js`, like `karambol/howto.js`, SVG art in the same style: "Pick and move" (click a piece, the dots show where it may go), "Special moves" (castling, en passant, promotion), "Winning" (checkmate wins; stalemate, repetition, fifty moves and too few pieces are a draw; Resign gives up). With `seen` like the other games: shown before the first match and from `?`.
- **Resign:** a button in the footer during a match; the first click turns it into "Sure? Resign" for 3 seconds, a second click resigns (a sandboxed page cannot use `confirm`). In coworker mode it resigns for the player to move.
- **Undo:** a footer button shown only when `canUndo`; drops the agent's pending answer.
- **Play again:** `rematch`, with the `side` from the start sheet.

- [ ] **Step 1: Undo and Resign.** Check: Undo appears only against the agent on easy, takes back both moves, and works while the agent is still thinking; Resign needs two clicks and ends with "<name> resigned.".
- [ ] **Step 2: How to play** in `chess/howto.js`, passed as `steps` to `makeHud`. Check: it shows before the first match and from `?`.
- [ ] **Step 3: Build:** `npm run build -- chess` → prints `chess/dist/chess.html`, its size (expect about 3.4 MB like the others) and its SHA-256.
- [ ] **Step 4: Review Focus checks** in the browser, each must pass:
  - a 390×844 window in the top view: every square can be tapped, the promotion choice fits on screen, the footer buttons do not cover the board;
  - coworker mode: both views turn to the side to move, the banner names the right player, "Play again" swaps colours.
- [ ] **Step 5: In the office:** `GAMES_DIR=../multica-office-games` in the office's `.env`, restart it, click the board-game table: the card says Development, Play starts the game with the chosen agent's name and portrait, `Esc` closes it, a win is counted on the card. In the console, nothing from the game reaches `/api` or `/local`.
- [ ] **Step 6: Run** `npm test` in both repos → PASS.
- [ ] **Step 7: Commit** `git commit -m "Chess: undo, resign and how to play" -- chess/main.js chess/style.css chess/howto.js README.md`

The release (the `releases` branch, the tag `chess-v1.0.0`, the `url`, `sha256` and `bytes` in the office's `src/games.js`) and the merges wait for the owner.
