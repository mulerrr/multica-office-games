// The three pictures and sentences of "How to play".
const shirt = (x, y, color, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-12-22H12L30-10 22 4 15 0V26H-15V0L-22 4-30-10Z" fill="${color}" stroke="#2e1509" stroke-width="3" stroke-linejoin="round"/><path d="M-4-21H4V25H-4Z" fill="#fff3d6"/></g>`;
const ball = (x, y, r = 12) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffaf0" stroke="#2e1509" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r * 0.4}" fill="#26211d"/>`;
const picture = (inside) => `<svg viewBox="0 0 440 180" aria-hidden="true"><rect x="4" y="4" width="432" height="172" rx="14" fill="#4aa84a" stroke="#2e1509" stroke-width="4"/><path d="M220 6V174" stroke="#fff3d6" stroke-width="3" opacity=".6"/>${inside}</svg>`;
const goal = '<path d="M404 48H432V132H404" fill="#ffffff55" stroke="#fff3d6" stroke-width="6"/>';
const RED = '#c0392b', BLUE = '#34629c';

export const steps = () => [
  { title: 'Tap a card', art: picture(`<g class="hops">${shirt(130, 90, RED, 1.2)}</g><g class="kicked">${ball(206, 90)}</g>${goal}`), text: 'Press one of your paper shirts and pull back, like a slingshot. Let go, and the card hops forward and kicks the ball. Right-click, or go back to the card, to cancel.' },
  { title: 'Take turns', art: picture(`${shirt(110, 60, RED)}${shirt(150, 130, RED)}${ball(220, 90)}${shirt(300, 60, BLUE)}${shirt(340, 130, BLUE)}`), text: 'One tap each, with any of your five cards. Cards stay where they stop, so use them to block too. The ball bounces off the white edges.' },
  { title: 'Score three goals', art: picture(`${shirt(90, 90, RED, 1.1)}<g class="kicked" style="animation-delay:-1.2s">${ball(235, 90)}</g>${goal}${shirt(372, 60, BLUE)}`), text: 'You play to the right. After a goal everyone goes back, and the side that let it in kicks off. Three goals win the match.' },
];
