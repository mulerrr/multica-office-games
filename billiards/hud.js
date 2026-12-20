// What is on screen around the table.
import { kindOf } from './rules.js';
import { colorOf } from './balls.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
const KIND = { solid: 'solids', stripe: 'stripes' };
const GROUP = { solid: [1, 2, 3, 4, 5, 6, 7], stripe: [9, 10, 11, 12, 13, 14, 15] };
const FOUL = {
  'potted-cue': 'the cue ball went in', 'nothing-hit': 'the cue ball hit nothing',
  'wrong-ball': 'the wrong ball was hit first', 'no-rail': 'no ball reached a cushion',
};

// What the last shot changed, in a sentence. names[0] is always "You".
export function newsOf({ last }, names) {
  if (!last) return '';
  if (last.foul) return `Foul: ${FOUL[last.foul]}. ${last.by === 1 ? 'You place' : `${names[1]} places`} the cue ball.`;
  if (last.kind) return `${names[last.by]} ${last.by === 0 ? 'are' : 'is'} ${KIND[last.kind]}.`;
  return last.eight === 'respot' ? 'The 8 went in on the break. It goes back on its spot.' : '';
}
export function endOf({ winner, last }, names) {
  const how = { won: '', early: ' too early', foul: ' with a foul', 'wrong-pocket': ' in the wrong pocket' }[last.eight];
  return [winner === 0 ? 'You win!' : `${names[1]} wins`, `${names[last.by]} potted the 8${how}.`];
}

// on: { view(v), again(), pocket(), mute(), spin(side, top) }
export function makeHud({ names, portrait, on }) {
  const plates = names.map((name, p) => {
    const face = p === 1 && portrait ? Object.assign(make('img', 'face'), { src: portrait, alt: '' }) : make('span', 'face', [...name][0]);
    const text = make('div'), left = make('div', 'left');
    text.append(make('span', 'name', name), left);
    $(`who${p}`).append(face, text);
    return { box: $(`who${p}`), left };
  });

  for (const [id, act] of Object.entries({
    player: () => on.view('player'), top: () => on.view('top'), again: on.again, rematch: on.again, pocket: on.pocket, mute: on.mute,
    spin: () => { $('pad').hidden = !$('pad').hidden; }, centre: () => on.spin(0, 0),
  })) $(id).addEventListener('click', act);

  const pad = $('pad').querySelector('.cueball'), dots = [$('spin').querySelector('.cueball'), pad];
  const touch = (e) => {
    const b = pad.getBoundingClientRect();
    const side = ((e.clientX - b.left) / b.width - 0.5) * 2.6, top = (0.5 - (e.clientY - b.top) / b.height) * 2.6, far = Math.max(1, Math.hypot(side, top));
    on.spin(side / far, top / far);
  };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); touch(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) touch(e); });

  let timer = 0;
  $('hud').hidden = false;
  return {
    strip: $('power'),
    closePad() { $('pad').hidden = true; },
    power(p) { $('power').style.setProperty('--p', p); },
    spin(side, top) { for (const d of dots) { d.style.setProperty('--s', side); d.style.setProperty('--t', top); } },
    view(v) { for (const id of ['player', 'top']) $(id).setAttribute('aria-pressed', id === v); },
    muted(m) { $('mute').textContent = m ? 'Sound off' : 'Sound on'; },
    // A line that goes away by itself, unless it asks for something.
    news(text, stay = false) {
      clearTimeout(timer);
      $('news').textContent = text;
      if (text && !stay) timer = setTimeout(() => { $('news').textContent = ''; }, 4500);
    },
    match(match, table, { turn, canCall }) {
      plates.forEach(({ box, left }, p) => {
        const kind = match.kinds[p];
        box.classList.toggle('on', match.winner === null && match.turn === p);
        left.replaceChildren(...(kind ? GROUP[kind].map((n) => {
          const dot = make('i', table.includes(n) ? kindOf(n) : 'gone');
          dot.style.setProperty('--c', colorOf(n));
          return dot;
        }) : ['Open table']));
        left.title = kind ? `${KIND[kind]}: ${GROUP[kind].filter((n) => table.includes(n)).length} left` : '';
      });
      $('turn').textContent = turn;
      $('pocket').hidden = !canCall;
    },
    end(lines) {
      $('end').hidden = !lines;
      if (!lines) return;
      $('end').querySelector('h1').textContent = lines[0];
      $('end').querySelector('p').textContent = lines[1];
      $('rematch').focus({ preventScroll: true });
    },
  };
}
