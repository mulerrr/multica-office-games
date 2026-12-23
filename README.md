# Multica Office games

Minigames for [Multica Office](https://github.com/mulerrr/multica-office). Each folder is one game.
The office downloads a game as one HTML file and plays it shut off from the office and the internet.

- `npm install` once.
- `npm run dev`, then open `http://localhost:5173/<game>/index.html`: the game by itself, with a pretend opponent.
- `npm run build -- <game>`: makes `<game>/dist/<game>.html` and prints its size and checksum.
- To play a build in the office, put `GAMES_DIR=../multica-office-games` in the office's `.env`, restart it, and reopen the game after each build.

`shared/office.js` is how a game talks to the office: who you play against, the save, the result and leaving.
Everything a game needs must be imported, so it ends up in the one file; it cannot load anything else.
`shared/` also holds what games on a small table have in common: `match.js` (turns, pulling back to shoot, the
agent, the save), `stage.js` (room, people, cameras), `hud.js`, `aimer.js` and `discs.js` (the physics).
Karambol and Tepuk Bola use them, with the room, people, sounds and styles of billiards.
Table Tennis (`pingpong`) is a real-time match against an agent or a coworker on the same keyboard.
The red racket uses the arrow keys and Space or mouse and touch. The blue racket uses A, D and W
in coworker mode. Use the overview or sit behind either player's racket in coworker mode.
Match progress is saved between points.
Chess (`chess`) is played at the office's board-game table against an agent (easy, normal or hard) or a coworker.
Its rules (`engine.js`) and agent (`search.js`) have no screen, so `npm test` checks them, including perft counts.
Every game has two looks. The classic one is in its own file. When the office wears its Realistic theme, it
sends its models, textures and materials with the start message (`shared/look.js`; the office's `src/gameLook.js`),
and the game builds the same room with them (`billiards/lounge.js`). A game without them, in an older office or by
itself, looks classic. The bare tables for this come from the office's `blender/realistic_kit.py`.
`test-game` is not a game: it tries every message and checks that the rest is shut off.

## Releasing
The branch `releases` holds only the built files, and each version has a tag, such as `billiards-v1.0.0`.
The office downloads `https://raw.githubusercontent.com/mulerrr/multica-office-games/<tag>/<game>.html`;
put that address, the version, the size and the checksum in the office's `src/games.js`.
A released file never changes: a fix is a new version.

`npm test` runs every game's tests. `npm run assets` copies the furniture a game shows from the office repo
(next to this one, or `OFFICE_DIR`); run it after the office's models change.
