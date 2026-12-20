// The four pictures and sentences of "How to play".
const ball = (x, y, color, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="#2e1509" stroke-width="2"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.28}" fill="#fff" opacity=".7"/>`;
const stripe = (x, y, color) => `${ball(x, y, '#f8efd9')}<path d="M${x - 11} ${y - 5}H${x + 11}V${y + 5}H${x - 11}Z" fill="${color}"/>`;
const cue = (x) => `<path d="M${x} 0H${x - 150}" stroke="#d9a767" stroke-width="7" stroke-linecap="round"/><path d="M${x} 0h-4" stroke="#3f78b5" stroke-width="7"/>`;
const picture = (inside) => `<svg viewBox="0 0 440 180" aria-hidden="true"><rect x="4" y="4" width="432" height="172" rx="14" fill="#3f8f4f" stroke="#2e1509" stroke-width="4"/>${inside}</svg>`;

const ART = [
  picture(`<g transform="translate(120 100)"><g class="sway"><path d="M18 0H188" stroke="#fff3d6" stroke-width="4"/><circle cx="202" r="13" fill="#fff3d6" opacity=".5"/>${cue(-20)}</g>${ball(0, 0, '#fffaf0')}</g>${ball(347, 84, '#f2b51d')}`),
  picture(`<g transform="translate(220 90)"><g class="pull">${cue(-17)}</g>${ball(0, 0, '#fffaf0')}<path d="M24 0H120" stroke="#fff3d6" stroke-width="4" stroke-dasharray="8 8"/></g><g transform="translate(392 30)"><rect width="18" height="120" rx="9" fill="#2e1509"/><rect class="fills" x="3" y="3" width="12" height="114" rx="6" fill="#f2c94c"/></g>`),
  picture(`<circle cx="120" cy="90" r="62" fill="#fffaf0" stroke="#2e1509" stroke-width="3"/><circle class="touches" cx="120" cy="90" r="11" fill="#d8392b"/><g transform="translate(300 90)"><g class="follows">${ball(0, 0, '#fffaf0')}</g><g class="hits">${ball(46, 0, '#d8392b')}</g></g>`),
  picture(`${['#f2b51d', '#2f5fb3', '#d8392b', '#6a3d8f'].map((c, i) => ball(60 + i * 34, 60, c) + stripe(60 + i * 34, 120, c)).join('')}<path d="M205 90h44m-14-12 14 12-14 12" fill="none" stroke="#fff3d6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="365" cy="90" r="40" fill="#1c0f08" stroke="#ffd27a" stroke-width="6"/><g class="drops">${ball(365, 90, '#222', 19)}<circle cx="365" cy="90" r="10" fill="#fff"/><text x="365" y="95" text-anchor="middle" font-size="14" fill="#222">8</text></g>`),
];
const TITLES = ['Aim', 'Shoot', 'Choose where the cue hits', 'Win'];
const WIN = 'The first ball potted decides who has solids and who has stripes. Pot one of yours and you go again. After all seven, choose a pocket and pot the 8. After a foul, the other player places the cue ball.';
const MOUSE = [
  'Move the mouse to aim. The line shows where the cue ball goes. Hold Shift to aim more slowly. Player and Top, or the V key, change the view.',
  'Hold the mouse button, pull back, and let go. The further you pull, the harder the shot. Right-click to cancel.',
  'Click the white ball on the right, or press W A S D. High makes the cue ball roll on, low brings it back, and left or right changes how it leaves a cushion.',
  WIN,
];
const FINGER = [
  'In the Top view, touch where the cue ball should go. In the Player view, drag from side to side. The line shows where the cue ball goes.',
  'Drag the strip on the right down, and let go. The further you pull, the harder the shot. Push it back up to cancel.',
  'Tap the white ball on the right and choose a point. High makes the cue ball roll on, low brings it back, and left or right changes how it leaves a cushion.',
  WIN,
];
export const steps = () => (matchMedia('(pointer: coarse)').matches ? FINGER : MOUSE).map((text, i) => ({ title: TITLES[i], text, art: ART[i] }));
