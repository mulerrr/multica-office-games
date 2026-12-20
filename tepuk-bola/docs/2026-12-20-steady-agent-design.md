# Tepuk Bola: an agent that knows it can miss — design

Approved by the owner on 2026-12-20: option 1, and Hard may become much harder.
Mostly replaced the same day by `2026-12-20-kick-the-ball-design.md`.

## Intent
The agent tries taps out on a copy of the pitch, but judged them as if its aim were perfect and only then
aimed slightly wrong. It often chose a goal that the smallest error spoils. In 60 positions from
normal-against-normal matches, whenever a scoring tap existed, it scored 10% (easy), 24% (normal) and 38%
(hard) of the time, while the safest goal on the same list went in 13%, 29% and 67%. (The first figures shown
to the owner, 12%, 19% and 26%, were wrong: that measurement always took the first goal on the list.)

## Goals
- Hard scores at least 50% of the time when it has a scoring tap. 67% is about the most it can reach.
- Thinking stays under 300 ms, in the worker as now.
- Easy is weaker than normal, normal weaker than hard.

## Non-goals
Changing how far each level aims wrong, the physics, the rules, the looks, the save, or Karambol.
Releasing: that waits for the owner.

## Approaches
- **Try the best taps again with a wrong aim (chosen):** measures the real risk, own goals included.
- Average the score with neighbouring directions, as bolatepuk.com does: cheaper, but a ball off a card or
  post can go anywhere, so neighbours say less.
- Think several taps ahead: heavier, and it does not solve this.

## How
- `LEVELS` in `opponent.js` gets `best` (how many of the best taps are tried again) and `again` (how often):
  easy 0, normal 6 x 4, hard 12 x 8.
- Every one of them meets the same wrong aims, drawn as the final one is, so luck does not decide.
- Its value is the average of `worth` over those tries.
- Hard then weighs the other side's best answer as before, unless the best tap is a goal.

## Steps
1. Test: hard's taps, wrong aim included, score in most positions of a fixed set. Watch it fail.
2. Change `choose` in `opponent.js`.
3. Test: the same seed gives the same tap at every level, and the tap can be played.
4. Run all tests, then measure time, goals and matches against the old agent.

## Review focus
No scoring tap at all; only taps that risk an own goal; a ball against an edge or a card; an old saved match.

## Results (2026-12-20)
Old and new agent in the same positions, wrong aim included.

| | before | after | most it can reach |
|---|---|---|---|
| normal scores when it can | 24% | 27% | 29% |
| hard scores when it can | 38% | 65% | 67% |
| hard's own goals | 2.5% | 0.9% | |

40 matches each: new hard beat old hard 33 times and new normal 38 times; new normal beat old normal 23 times
(too close to call) and easy 38 times. Thinking, over 30 positions: normal 67 ms (slowest 90), hard 124 ms
(slowest 278).

The test for hard runs on positions from matches between easy agents, because easy does not change. There the
old agent scored with about 37% of all taps and the new one with 66%; the test asks for 50%.
