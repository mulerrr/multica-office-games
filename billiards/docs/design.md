# Billiards: design

8-ball against one of your agents, in 3D, in the office's own look. Approved by the owner.
Steps 1 and 2 of the order of work are built; until the opponent is there, you play both sides.

![Player view](player-view.webp)
![Top view](top-view.webp)

Both pictures are a mockup: the layout and look to aim for, not the finished game.

## Decided with the owner
- 8-ball, single-player against an agent; easy, normal or hard.
- Two ways to play, after the owner's two references:
  - **Player view:** low behind the cue ball, along the cue, with people watching past the table.
  - **Top view:** the whole table from straight above, with aiming lines and a power strip.

## Proposed here
- The references give the cameras, aiming and layout. The look stays the office's: green cloth, wood,
  brass, and the office's low-poly people instead of realistic ones.
- No coins or chat (both are in the second reference): nothing to bet, nobody to chat with.

## The two views
It is one 3D scene with two cameras, so both views play the same and look the same.
- A **Player / Top** switch at the bottom left, also `V`. It works at any time, keeps the aim, and
  glides between the two. The game remembers the last one used.
- **Player view:** after the hit the camera stays back and lifts a little, so you see where the balls
  go. On the opponent's turn it watches from your end of the table.
- Placing the cue ball and choosing the pocket for the 8 always show the top view, then glide back.
- **Top view:** the table lies across a wide window and stands upright on a narrow one or a phone.

## Taking a shot
| | Player view | Top view |
| --- | --- | --- |
| Aim | move the mouse left and right to turn around the cue ball | point where the cue ball should go |
| Fine aim | hold `Shift`, or the left and right arrow keys | same |
| Power | press, pull back, let go | same |
| Cancel | push forward again before letting go, or right-click | same |

- The power strip on the right shows the pull, and can be dragged itself. On a touch screen you drag
  the table to aim and the strip to shoot.
- **Spin:** click the small cue ball under the strip and choose where the cue hits it.
- **Aiming lines:** the cue ball's path, a ghost ball where it hits, and short lines for where both
  balls go next. Easy shows long lines, normal short ones, hard only the path to the ghost ball.

## Rules
The usual 8-ball, kept simple:
- The first ball potted after the break decides who has solids (1–7) and who has stripes (9–15).
- Pot one of yours and you go again. Clear your seven, then pot the 8 to win.
- **Foul:** potting the cue ball, hitting nothing, hitting the wrong kind first, or no ball reaching a
  cushion or pocket after the hit. The other player may then place the cue ball anywhere.
- Potting the 8 too early, or with a foul, loses. On the break it is put back on its spot.
- For the 8 you click the pocket first. Other shots need no call.
- You break the first match; after that the loser does.

## The agents
- Your **opponent** is the agent you picked, with their own face and clothes. They stand by the table
  with a cue, and lean in and shoot on their turn.
- Up to four **others from your office** watch. They clap at a good pot, hold their heads at a near
  miss and cheer at the end. They are only scenery in the game; their work in Multica is untouched.
- For this the office must also send which character each one is. `start` gets
  `opponent.character` and `watchers: ['07_skater_tee', …]`: looks only, no names. Without them the
  game picks some itself. This is a small addition to the office's `game-addons` branch.

## How the opponent plays
It tries possible shots in the same physics the game uses, scores them (pots, fouls, where the cue ball
ends up), picks one, and then aims slightly wrong on purpose.

| | Aim error | Thinks ahead |
| --- | --- | --- |
| Easy | large; misses many plain shots | no |
| Normal | some; pots most plain shots | a little |
| Hard | small | plans its next ball, and plays safe when there is no shot |

It thinks in a web worker so the picture never stutters, and takes one to three seconds.

## Physics
Our own, flat, at a fixed small step: the balls stay on the cloth, so height is not needed. Sliding that
turns into rolling, ball to ball, cushions, side spin, pockets with jaws. The same shot always gives the
same result, which makes it testable and lets the opponent try shots. No jump shots.
The drawn balls turn from the same numbers, and tip over the edge when they drop.

## On screen
- Top: you and the opponent with the balls each has left; a brass edge around whoever's turn it is.
- Middle: whose turn, or what just happened ("Foul: the cue ball went in").
- Start: difficulty and **Play**, or **Continue** for a match you left. End: who won, **Again**, **Quit**.
- Sound: cue, balls, cushion, pocket and clapping, made in code; one mute button.
- Lilita One and the office's wood panels, as in the mockup.

## Keeping it light
- The office stops drawing while you play, so the game has the graphics card to itself.
- Nothing moving: it draws only when something changes. People and lamps are cheap low-poly models.
- It lowers sharpness and shadows by itself when a PC cannot keep up.
- One file of about 4 MB. Most of it is the office's people; only the furniture used is included.

## Files
| File | Holds |
| --- | --- |
| `physics.js` | balls, cushions, pockets; no three.js |
| `rules.js` | turns, fouls, winning; no three.js |
| `opponent.js` | choosing a shot, in a worker |
| `table.js`, `balls.js`, `people.js`, `room.js` | the 3D scene |
| `aim.js` | the cue, the aiming lines, the rings around pockets |
| `views.js` | the two cameras and the glide |
| `controls.js` | mouse, touch and keys |
| `hud.js`, `style.css` | what is on screen |
| `sound.js` | the knocks |
| `main.js` | the match, the save, the office |

The people and furniture models are copied from the office repo by a script, not edited here.
**Saved:** view, difficulty, sound, and the unfinished match after each shot.

## Tests
- **Physics:** speed never grows by itself, balls never overlap or leave the table, a straight shot
  stays straight, the same shot gives the same result.
- **Rules:** one test per rule above.
- **Opponent:** against itself many matches end, with no illegal shot; hard beats normal, normal beats easy.
- **In the office, in a browser:** both views, switching while aiming, a full match, leave and continue,
  wins counted, nothing blocked by the sandbox, phone size, and drawing speed.

## Order of work
1. Physics, rules and tests, with a plain top view.
2. The table, room and balls; both views and aiming. **The owner tries how it feels.**
3. The opponent and the three levels.
4. People, sounds, start and end screens; then the checks in the office.

## Not in the first version
Other games (9-ball, snooker), two people on one PC, choosing cues or cloth, replays.
