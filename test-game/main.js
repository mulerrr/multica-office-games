// Not a real game: it proves each message works, and that nothing else does.
import './style.css';
import { connect } from '../shared/office.js';

const $ = (id) => document.getElementById(id);
let clicks = 0;
const office = connect(({ opponent, save }) => {
  clicks = save?.clicks ?? 0;
  $('count').textContent = clicks;
  $('title').textContent = `Playing against ${opponent.name}`;
  if (opponent.portrait) $('portrait').src = opponent.portrait;
});
$('click').onclick = () => { $('count').textContent = ++clicks; office.save({ clicks }); };
$('win').onclick = () => office.result(true);
$('lose').onclick = () => office.result(false);
$('quit').onclick = () => office.exit();

const there = location.ancestorOrigins?.[0] ?? location.origin; // the office's address
const read = (url, options) => async () => { await fetch(url, options); };
const picture = (url) => () => new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = url; });
const SHUT_OFF = {
  'your Multica data': read(`${there}/api/workspaces`, { mode: 'no-cors' }),
  'the office settings': read(`${there}/local/config`, { mode: 'no-cors' }),
  'the list of games': read(`${there}/local/games`, { mode: 'no-cors' }),
  'the internet': read('https://example.com/', { mode: 'no-cors' }),
  'a picture from the office': picture(`${there}/ui/people/01_green_hoodie.webp`),
  'the office page': async () => { if (!window.parent.document.body) throw new Error(); },
  'the browser storage': async () => { localStorage.getItem('x'); },
};
// and what a game does need
const NEEDED = {
  '3D graphics': async () => { if (!document.createElement('canvas').getContext('webgl2')) throw new Error(); },
  'sound': async () => { new AudioContext(); },
  'its own embedded files': read('data:text/plain,hi'),
};
async function check(tries, good) {
  for (const [what, run] of Object.entries(tries)) {
    let reached = true;
    try { await run(); } catch { reached = false; }
    const li = document.createElement('li');
    li.className = reached === good ? 'fine' : 'wrong';
    li.textContent = `${what}: ${reached ? 'reached' : 'shut off'}`;
    $('checks').append(li);
  }
}
await check(SHUT_OFF, false);
await check(NEEDED, true);
document.body.dataset.checked = document.querySelectorAll('.wrong').length ? 'wrong' : 'fine';
