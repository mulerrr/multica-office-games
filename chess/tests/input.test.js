import { test } from 'node:test';
import assert from 'node:assert/strict';
import { squareFor, sideOf } from '../input.js';
import { newMatch, stateOf, move } from '../match.js';
import { START, fromFen } from '../engine.js';

const board = fromFen(START).board;
test('a click on a lit square behind a piece moves there, not to that piece', () => {
  // the knight on g1 is picked, f3 is lit; the click's raised hit lands on the f2 pawn
  assert.equal(squareFor({ high: 13, floor: 21, board, targets: [{ sq: 21 }, { sq: 23 }] }), 21);
});
test('a click on a piece body picks that piece', () => {
  assert.equal(squareFor({ high: 12, floor: 20, board, targets: [] }), 12);
});
test('a click over an empty square uses the floor', () => {
  assert.equal(squareFor({ high: 28, floor: 36, board, targets: [] }), 36);
  assert.equal(squareFor({ high: null, floor: null, board, targets: [] }), null);
});
test('the view side: coworkers follow the colour to move, against the agent it is always yours', () => {
  const two = newMatch({ against: 'two', level: 'normal', names: ['A', 'B'] });
  assert.equal(sideOf(two, stateOf(two).turn), 0);
  const after = move(two, 'e2e4');
  assert.equal(sideOf(after, stateOf(after).turn), 1);
  const agent = move(newMatch({ against: 'agent', level: 'easy', names: ['You', 'B'], side: 'white' }), 'e2e4');
  assert.equal(sideOf(agent, stateOf(agent).turn), 0);
});
