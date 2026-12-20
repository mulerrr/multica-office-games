// The pictures and sentences of "How to play".
const shirt = (x, y, color, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-12-22H12L30-10 22 4 15 0V26H-15V0L-22 4-30-10Z" fill="${color}" stroke="#2e1509" stroke-width="3" stroke-linejoin="round"/><path d="M-4-21H4V25H-4Z" fill="#fff3d6"/></g>`;
const ball = (x, y, r = 12) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffaf0" stroke="#2e1509" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="#26211d"/>`;
const picture = (inside) => `<svg viewBox="0 0 440 180" aria-hidden="true"><rect x="4" y="4" width="432" height="172" rx="14" fill="#4aa84a" stroke="#2e1509" stroke-width="4"/><path d="M220 6V174" stroke="#fff3d6" stroke-width="3" opacity=".6"/>${inside}</svg>`;
const goal = '<path d="M404 48H432V132H404" fill="#ffffff55" stroke="#fff3d6" stroke-width="6"/>';
const RED = '#c0392b', BLUE = '#34629c';

const path = (d, color = '#fff8e2') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13"/>`;
const cross = (x, y) => `<path d="M${x - 10} ${y - 10}L${x + 10} ${y + 10}M${x + 10} ${y - 10}L${x - 10} ${y + 10}" stroke="#ffd27a" stroke-width="6" stroke-linecap="round"/>`;

export const steps = () => [
  { title: 'Pull back from the ball', art: picture(`${goal}<path d="M60 90H190" stroke="#f2c94c" stroke-width="6"/><circle cx="60" cy="90" r="9" fill="#f2c94c"/>${shirt(160, 90, RED, 1.1)}${path('M230 90H390')}<g class="kicked">${ball(206, 90)}</g>`), text: 'Press the ball, pull back and let go. The ball goes the other way, along the dots. The farther you pull, the harder the kick. Right-click, or go back to the ball, to cancel.' },
  { title: 'Over them, or along the grass', art: picture(`${shirt(60, 110, RED)}${ball(100, 122)}${shirt(190, 110, BLUE)}${path('M112 112Q200 -20 300 122')}${cross(304, 124)}${goal}`), text: 'Choose Ground, Chip, Lob or Curve below, or press 1 to 4. A chip and a lob fly over cards and land at the cross; a lob goes higher and comes down sooner. A curve bends towards the goal.' },
  { title: 'The nearest card kicks', art: picture(`${shirt(80, 60, RED)}${shirt(250, 124, RED, 1.15)}<circle cx="250" cy="126" r="42" fill="none" stroke="#ffd27a" stroke-width="5"/>${ball(300, 130)}${shirt(370, 50, BLUE)}${path('M112 70L282 124')}`), text: 'When the ball stops, the card nearest to it kicks next, yours or theirs. So pass to your own cards. Three kicks in a row are the most, then the other side has the ball.' },
  { title: 'Score three goals', art: picture(`${shirt(90, 90, RED, 1.1)}<g class="kicked" style="animation-delay:-1.2s">${ball(235, 60)}</g>${goal}${shirt(392, 104, BLUE)}`), text: 'You play to the right. The keeper moves by itself to stop the ball, so aim away from it. After a goal the side that let it in kicks off. Three goals win the match.' },
];
