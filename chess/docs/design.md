# Chess: design

Chess against one of your agents or a coworker, in 3D, at the office's board-game table.
Approved by the owner on 2026-12-21.

## Intent
The board-game table in the lounge is the one game furniture that cannot be played yet. Chess makes it
playable, like the billiards, karambol, tepuk bola and ping-pong tables, and in the same family: the same room,
people, cameras, sheets and sounds. It is for casual play with coworkers and agents, not for serious players.

## Decided with the owner
- The agent is casual to middling: our own small chess engine, easy, normal and hard. No Stockfish (it would
  add megabytes and its GPL licence).
- 3D at the board-game table, in the style of the other games (the approach below).
- The proposal below as played back: the office side, the rules, the levels, undo and no clock.

## Non-goals
- A strong engine, an opening book, analysis or ratings.
- A chess clock, playing over the internet, puzzles, notation import or export (PGN/FEN).
- Variants (Chess960 and so on).
- Turning `shared/match.js` into code for turn-based games.

## Anti-goals
- The picture stutters or freezes while the agent thinks.
- A move the rules allow is refused, or one they forbid is accepted. Getting the rules right comes before
  everything else.
- The agent takes so long, or is so strong at "easy", that it stops being fun.

## Approaches
- **3D at the board-game table (chosen):** `shared/stage.js` for the room, people, cameras and the table from the
  office kit, with a new 8×8 board. Click a piece, then a lit square. The engine thinks in a Web Worker. Its own
  loop for turns and the save, because `shared/match.js` is made for pulling back and shooting.
- **A flat 2D board:** quickest and clearest, but out of place among the other games, and the office's table
  does not show.
- **Extend `shared/match.js` for turn-based games:** would serve later board games, but mixes chess into
  karambol and tepuk bola, so a change for chess can break them. Not worth it for one game.

## In the office (multica-office repo)
- `blender/office_template.py`, `game_table`: the 4×4 board with draughts becomes a chess board of 8×8 squares
  on the same 0.52 m cream plate (0.06 m squares inside a thin border), with the 32 pieces in their starting
  places. The pieces are nodes named `loose*`, so the game drops them and uses its own. The die stays.
- The new pieces stay small and low-poly enough for the office: each kind is one simple lathe shape
  (pawn, rook, knight as a simple block-and-head, bishop, queen, king), in cream and dark wood.
- `src/games.js`: `{ id: 'chess', name: 'Chess', about: '…', furniture: 'gametable' }`, without a `url` until
  it is released.
- Idle agents keep sitting at the table as they do now (`boardgame` in `src/activities.js`); nothing changes there.
- After the model changes, `npm run assets` in the games repo also refreshes the room of billiards and the others,
  which show this table in the background. That is fine; their released files only change with a new version.

## Playing (multica-office-games repo, `chess/`)
- Against an agent (easy, normal, hard) or two people on one PC, chosen on the start sheet as in the other games.
- Against an agent: the colour is drawn each match, or you pick white or black on the start sheet.
  White moves first.
- Against a coworker: the tilted view turns to the side of whoever moves. The top view turns too, so the side
  to move is at the bottom.
- Words on screen in English, like the other games (my call).
- Tilted and top view, `V`, as in the other games. "How to play" before the first match and from `?`.
- **Moving:** click (or tap) one of your pieces, and the squares it may go to light up (a dot, a ring on a
  capture). Click one of them and the piece slides there, a knight hops. Click elsewhere or right-click to let
  go. Dragging the piece also works. With the keyboard: arrow keys move a cursor, `Enter` picks and drops.
- **Marks:** the last move's two squares, and the king in check in red.
- **Promotion:** a small choice of queen, rook, bishop or knight appears above the square.
- **Banner** as in the other games: whose turn, "Check", and the end with why (checkmate, stalemate,
  repetition, 50 moves, not enough to mate, resigned).
- **Resign** button, asks first. **Undo** only against an agent on easy: it takes back your last move and the
  agent's answer.
- **Captured pieces** stand beside the board on each side's side.
- **Sounds** made in code like the other games: a wooden tap on a move, a heavier one on a capture, a tone for
  check and for the end.
- **Save:** the match in progress (moves from the start, so repetition still counts after reopening), view,
  mute, the last start-sheet choice. Wins and losses go to the office only against an agent.
  A draw is neither: `result` is sent only for a win or a loss.

## Rules
Full FIDE rules for moves and game end: castling both ways (not out of, through or into check, and not after
the king or that rook has moved), en passant only right after the double step, promotion, check, checkmate,
stalemate, threefold repetition (same position, same side to move, same castling and en passant rights),
the 50-move rule, and insufficient material (king against king, king and bishop or knight against king, kings
and same-coloured bishops). Draws by repetition and 50 moves are automatic, no claim needed.

## The agent
- One engine (`engine.js`, no three.js, so it can be tested in Node): move generation, alpha-beta with
  iterative deepening, capture search at the leaves, piece values and simple square tables.
- **Easy:** looks about 1 to 2 moves ahead and now and then plays a weaker move on purpose.
- **Normal:** about 3 moves ahead.
- **Hard:** as deep as it gets in about 2 seconds.
- It runs in a Web Worker (`thinker.js`, like karambol's). The agent "thinks" at least about a second before
  moving, so it does not feel instant, and its person leans over the table while it does.
- Leaving or closing mid-thought drops the answer.

## Code
| File | Holds |
| --- | --- |
| `chess/engine.js` | board, legal moves, game end, search; no DOM |
| `chess/thinker.js` | the Worker around the engine |
| `chess/pieces.js` | the 3D pieces, the marks, moving and hopping |
| `chess/main.js` | the match loop, input, cameras, HUD, save, talking to the office |
| `chess/howto.js` | the pictures and sentences of "How to play" |
| `chess/tests/` | rules and engine tests |

Uses `shared/office.js`, `shared/stage.js`, `shared/hud.js` and the billiards room, people and sound, as karambol does.

## When things go wrong
| What | Then |
| --- | --- |
| a saved match cannot be read or is illegal | a fresh start sheet; the bad save is dropped |
| the Worker fails | the agent plays a legal move picked on the page, so the match goes on |
| the window is closed mid-move | the move is saved only once it is made |

## Tests
- Move counts from known positions (perft) to depth 3 or 4, including the standard tricky positions for
  castling, en passant and promotion.
- Each game end, checkmate in one found on every level, no illegal move ever chosen, a saved match restored
  with its repetition count.
- In the browser: both colours, coworker mode, promotion, undo, resign, top view on a phone-sized window,
  and in the office through the sandbox.

## Order of work
1. Office: the board and pieces in Blender, the kit exported, `chess` in the list (office branch `chess`).
2. Games repo: the engine and its tests.
3. The 3D game, the HUD and the save.
4. Check in the office. The public release waits for the owner.

## Left to the builder
Exact piece shapes and colours, whether the players sit on the stools or stand beside them (whatever the
shared people can do), the camera angles, wording and sounds, the search's values and depths as
long as the levels feel as described, and how the captured pieces are laid out.
