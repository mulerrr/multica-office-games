// The three pictures and sentences of "How to play".
const square = (f, r, dark) => `<rect x="${110 + f * 30}" y="${30 + r * 30}" width="30" height="30" fill="${dark ? '#6b3518' : '#f1e5c6'}"/>`;
const board = (inside) => `<svg viewBox="0 0 440 180" aria-hidden="true"><rect x="4" y="4" width="432" height="172" rx="14" fill="#c97a3d" stroke="#2e1509" stroke-width="4"/><rect x="106" y="26" width="248" height="128" fill="#2e1509"/>${Array.from({ length: 32 }, (_, i) => square(i % 8, Math.floor(i / 8), (i % 8 + Math.floor(i / 8)) % 2)).join('')}<g transform="translate(0 30)">${inside}</g></svg>`;
const man = (f, r, white, letter) => `<g transform="translate(${125 + f * 30} ${15 + r * 30})"><circle r="11" fill="${white ? '#efe3c4' : '#2a2925'}" stroke="#2e1509" stroke-width="2"/><text y="5" text-anchor="middle" font-size="13" fill="${white ? '#2e1509' : '#efe3c4'}">${letter}</text></g>`;
const dot = (f, r) => `<circle cx="${125 + f * 30}" cy="${15 + r * 30}" r="5" fill="#2f7a2a" opacity="0.8"/>`;
const ring = (f, r) => `<circle cx="${125 + f * 30}" cy="${15 + r * 30}" r="13" fill="none" stroke="#2f7a2a" stroke-width="3"/>`;

export const steps = () => [
  {
    title: 'Pick and move',
    art: board(`<rect x="${110 + 3 * 30}" y="${2 * 30}" width="30" height="30" fill="#7fd06a" opacity="0.6"/>${man(3, 2, true, 'N')}${dot(1, 1)}${dot(5, 1)}${dot(2, 0)}${dot(4, 0)}${ring(1, 3)}${man(1, 3, false, 'p')}`),
    text: 'Click one of your pieces: dots show where it may go, a ring what it may take. Click a dot to move. You can also drag it there, or use the arrow keys and Enter.',
  },
  {
    title: 'Special moves',
    art: board(`${man(4, 3, true, 'K')}${man(7, 3, true, 'R')}${dot(6, 3)}${man(1, 0, true, 'P')}<text x="155" y="-6" font-size="15" fill="#fff3d6" text-anchor="middle">Q R B N</text>`),
    text: 'Castle by moving the king two squares toward a rook. A pawn that reaches the far side becomes a queen, rook, bishop or knight: you choose. En passant works too.',
  },
  {
    title: 'Winning',
    art: board(`<rect x="${110 + 4 * 30}" y="0" width="30" height="30" fill="#d8392b" opacity="0.6"/>${man(4, 0, false, 'k')}${man(4, 2, true, 'Q')}${man(4, 3, true, 'K')}`),
    text: 'Checkmate wins. Stalemate, the same position three times, fifty moves without a capture or a pawn move, or too few pieces left is a draw. Resign gives the match away.',
  },
];
