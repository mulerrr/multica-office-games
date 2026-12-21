import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, rematch, stateOf, move, canUndo, undo, resign, restore } from '../match.js';

const two = () => newMatch({ against: 'two', level: 'normal', names: ['Ann', 'Bo'], side: 'random' });
const agent = (level = 'easy', side = 'white') => newMatch({ against: 'agent', level, names: ['You', 'Basil'], side });
const moves = (m, list) => list.reduce(move, m);

test('colours', () => {
  assert.equal(agent('easy', 'black').white, 1);
  assert.equal(agent('easy', 'white').white, 0);
  assert.equal(newMatch({ against: 'agent', level: 'easy', names: ['You', 'B'], side: 'random', random: () => 0.9 }).white, 1);
  assert.equal(newMatch({ against: 'agent', level: 'easy', names: ['You', 'B'], side: 'random', random: () => 0.1 }).white, 0);
  assert.equal(two().white, 0);
  assert.equal(rematch(two()).white, 1);
  assert.equal(rematch(rematch(two())).white, 0);
  assert.equal(rematch(agent('easy', 'black')).white, 1);
});
test('turns follow the colours', () => {
  assert.equal(stateOf(agent('easy', 'black')).turn, 1);
  assert.equal(stateOf(move(agent('easy', 'black'), 'e2e4')).turn, 0);
});
test('a finished match', () => {
  const m = moves(two(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.deepEqual(stateOf(m).outcome, { winner: 1, why: 'checkmate' });
  assert.throws(() => move(m, 'a2a3'));
  assert.throws(() => move(two(), 'e2e5'));
});
test('captured pieces', () => {
  assert.deepEqual(stateOf(moves(two(), ['e2e4', 'd7d5', 'e4d5'])).taken, [['p'], []]);
});
test('the last move', () => {
  assert.equal(stateOf(two()).last, null);
  assert.deepEqual([stateOf(move(two(), 'e2e4')).last.from, stateOf(move(two(), 'e2e4')).last.to], [12, 28]);
});
test('undo: only against the agent on easy, takes back both moves', () => {
  const m = moves(agent(), ['e2e4', 'e7e5']);
  assert.ok(canUndo(m));
  assert.deepEqual(undo(m).moves, []);
  assert.deepEqual(undo(move(agent(), 'e2e4')).moves, []);
  assert.ok(!canUndo(agent()));
  assert.ok(!canUndo(moves(agent('normal'), ['e2e4', 'e7e5'])));
  assert.ok(!canUndo(move(two(), 'e2e4')));
  assert.deepEqual(undo(moves(agent('easy', 'black'), ['e2e4', 'e7e5', 'g1f3'])).moves, ['e2e4']);
  assert.ok(!canUndo(move(agent('easy', 'black'), 'e2e4')));
});
test('resign', () => {
  assert.deepEqual(stateOf(resign(two(), 0)).outcome, { winner: 1, why: 'resigned' });
  assert.throws(() => move(resign(two(), 0), 'e2e4'));
});
test('restore keeps repetition and refuses bad saves', () => {
  const m = moves(two(), ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
  assert.equal(stateOf(restore(JSON.parse(JSON.stringify(m)))).outcome.why, 'repetition');
  assert.deepEqual(restore(JSON.parse(JSON.stringify(move(agent(), 'e2e4')))), move(agent(), 'e2e4'));
  for (const bad of [null, 1, 'x', {}, { ...two(), moves: ['e2e5'] }, { ...two(), white: 3 }, { ...two(), moves: 'e2e4' },
    { ...two(), against: 'cat' }, { ...two(), names: ['a'] }, { ...two(), resigned: 5 }, { ...two(), level: 'god' }])
    assert.equal(restore(bad), null, JSON.stringify(bad));
});
test('a finished match cannot be resigned', () => {
  const m = moves(two(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.throws(() => resign(m, 1));
});
