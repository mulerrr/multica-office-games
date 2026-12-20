# Tepuk Bola: kick the ball itself — design

Approved by the owner on 2026-12-20, with five a side. It replaces the sliding cards, and with them most of
`2026-12-20-steady-agent-design.md`; trying the best kicks again with a wrong aim stays.

## Intent
Cards were pushed into the ball, like billiards. The owner wants it to play like bolatepuk.com: who stands
where, how the ball is kicked, and how one chooses where it flies and lands. We took the ideas from reading
that game's public code. The rules, numbers and code here are our own; nothing of theirs is copied.

## How it plays
- **Kick:** pull back from the ball, and it goes the other way. Farther is harder. The kicker turns behind it.
- **Kinds:** ground, chip, lob and curve (buttons, or keys 1 to 4). Dots show the way, a cross the landing.
  A ball higher than 6 cm passes over a card; the bar is at 9.5 cm. A curve bends to the middle of the goal.
- **Turn:** the card nearest to the ball kicks next, from either side. Three kicks in a row at most.
- **Places:** a keeper and 1-2-1. Cards go back after a kick; an attacker in the other half stays until the
  ball is lost. The keeper moves by itself after 0.2 s.
- **Kept:** the table, the shirts, edges that bounce (so no throw-ins), three goals.
- A ball that stops at an edge is put 7 cm from it, so a card fits behind; others keep 8.5 cm away.
- **Table view:** the camera stays behind and above the kicker, looking where the player's side plays to. It follows
  the ball, turns less while the other side kicks, and stands still while one aims. The top view is as before.

## Where
`pitch.js` the flight, `rules.js` the turns, `opponent.js` the agent, `aimer.js` the dots, `cards.js` the look.
`shared/match.js` and `hud.js` gained optional hooks; Karambol uses none of them. `rules: 2` in `main.js`
drops matches saved under the old rules and shows how to play once more.

## Measured (12 matches a level against itself)
Goals come almost only from within 40 cm of the goal, so a side has to bring the ball forward. Hard scores
with about a third of its kicks. Thinking: at most 29 ms. Hard beat normal 10 of 12, normal beat easy 11 of 12.
