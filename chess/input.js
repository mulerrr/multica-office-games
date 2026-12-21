// Which square a click means, and which side the view is on. No screen here, so it can be tested.

// high: the square under the click on a level through the pieces' bodies; floor: on the board itself.
// A lit square wins: the raised level can land on the piece just in front of it.
export function squareFor({ high, floor, board, targets }) {
  if (floor !== null && targets.some((t) => t.sq === floor)) return floor;
  if (high !== null && board[high]) return high;
  return floor;
}

// 0: the near side (+z), 1: the far side. Coworkers see from the side of the colour to move; against the
// agent you always sit on side 0 (the board turns when you play black).
export const sideOf = (match, turn) => (match.against === 'two' && (turn === match.white ? 'w' : 'b') === 'b' ? 1 : 0);
