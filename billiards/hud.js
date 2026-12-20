// What is on screen around the table.
import { kindOf } from './rules.js';
import { colorOf } from './balls.js';
import { steps } from './howto.js';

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

const isYou = (name) => name === 'You';
export const turnOf = (name) => (isYou(name) ? 'Your turn' : `${name}'s turn`);

// What the last shot changed, in a sentence. Against an agent names[0] is "You".
export function newsOf({ last }, names) {
  if (!last) return '';
  if (last.foul) return `Foul: ${FOUL[last.foul]}. ${names[1 - last.by]} ${isYou(names[1 - last.by]) ? 'place' : 'places'} the cue ball.`;
  if (last.kind) return `${names[last.by]} ${isYou(names[last.by]) ? 'are' : 'is'} ${KIND[last.kind]}.`;
  return last.eight === 'respot' ? 'The 8 went in on the break. It goes back on its spot.' : '';
}
export function endOf({ winner, last }, names) {
  const how = { won: '', early: ' too early', foul: ' with a foul', 'wrong-pocket': ' in the wrong pocket' }[last.eight];
  return [isYou(names[winner]) ? 'You win!' : `${names[winner]} wins`, `${names[last.by]} potted the 8${how}.`];
}

// What hitting the ball there does, in a sentence.
function effectOf(side, top) {
  const roll = top > 0.2 ? 'The cue ball rolls on after the hit' : top < -0.2 ? 'The cue ball comes back after the hit' : '';
  const turn = side > 0.2 ? 'right' : side < -0.2 ? 'left' : '';
  if (!roll && !turn) return 'A plain hit in the middle.';
  if (!turn) return `${roll}.`;
  return roll ? `${roll}, and leaves a cushion more to the ${turn}.` : `The cue ball leaves a cushion more to the ${turn}.`;
}

// agent: { name, portrait }. on: { view(v), again(), pocket(), mute(), spin(side, top), menu(), help(),
// proceed(), play({ against, level, names }) }
export function makeHud({ agent, on }) {
  const faceOf = (name, isAgent) => (isAgent && agent.portrait
    ? Object.assign(make('img', 'face'), { src: agent.portrait, alt: '' })
    : make('span', 'face', name.match(/^Player (\d)$/)?.[1] ?? [...name][0]));
  const showPad = (open) => { $('pad').hidden = !open; if (open) $('banner').hidden = true; $('spin').setAttribute('aria-expanded', open); };
  let plates = [], faces = [];

  // ---- the sheets over the table: who plays, and how to play
  const form = $('start').querySelector('form'), behind = [...$('hud').children].filter((e) => !e.matches('.sheet'));
  const sheet = (id) => {
    for (const e of $('hud').querySelectorAll('.sheet')) e.hidden = e.id !== id;
    for (const e of behind) e.inert = !!id;
  };
  const choice = () => {
    const d = new FormData(form);
    return { against: d.get('against'), level: d.get('level'), names: [d.get('one').trim() || 'Player 1', d.get('two').trim() || 'Player 2'] };
  };
  const chosen = () => { const two = choice().against === 'two'; $('levels').hidden = two; $('names').hidden = !two; };
  $('rival').textContent = agent.name;
  $('start').querySelector('.face').replaceWith(faceOf(agent.name, true));
  form.addEventListener('change', chosen);
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); on.play(choice()); } });

  let page = 0, pages = [], after = null;
  function turnTo(i) {
    page = i;
    const { title, text, art } = pages[i], end = i === pages.length - 1;
    $('howto-count').textContent = `How to play: ${i + 1} of ${pages.length}`;
    $('howto-title').textContent = title;
    $('howto-text').textContent = text;
    $('howto-art').innerHTML = art;
    $('howto-back').hidden = i === 0;
    $('howto-skip').hidden = end;
    $('howto-next').textContent = end ? 'Got it' : 'Next';
  }
  const help = (then) => { after = then; pages = steps(); turnTo(0); sheet('howto'); $('howto-next').focus(); };
  const helped = () => { sheet(null); after(); };

  for (const [id, act] of Object.entries({
    player: () => on.view('player'), top: () => on.view('top'), rematch: on.again, pocket: on.pocket, mute: on.mute,
    menu: on.menu, change: on.menu, help: on.help, continue: on.proceed, play: () => on.play(choice()),
    'start-help': () => help(() => { sheet('start'); $('start-help').focus(); }),
    'howto-back': () => turnTo(page - 1), 'howto-skip': helped, 'howto-next': () => (page === pages.length - 1 ? helped() : turnTo(page + 1)),
    spin: () => showPad($('pad').hidden), centre: () => on.spin(0, 0), done: () => showPad(false),
  })) $(id).addEventListener('click', act);

  const pad = $('pad').querySelector('.cueball'), dots = [$('spin').querySelector('.cueball'), pad];
  const touch = (e) => {
    const b = pad.getBoundingClientRect();
    const side = ((e.clientX - b.left) / b.width - 0.5) * 2.6, top = (0.5 - (e.clientY - b.top) / b.height) * 2.6, far = Math.max(1, Math.hypot(side, top));
    on.spin(side / far, top / far);
  };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); touch(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) touch(e); });

  let timer = 0, bannerTimer = 0;
  $('hud').hidden = false;
  return {
    strip: $('power'),
    // two names, and whether the second is the agent
    players(names, agentPlays) {
      faces = names.map((name, p) => faceOf(name, agentPlays && p === 1));
      plates = names.map((name, p) => {
        const box = $(`who${p}`), text = make('div'), left = make('div', 'left');
        text.append(make('span', 'name', name), left);
        box.replaceChildren(faces[p], text);
        return { box, left };
      });
    },
    // ongoing: the match that can go on, in a few words, or null. The rest is what was chosen last time.
    start({ ongoing, against, level, names }) {
      $('continue').hidden = !ongoing;
      $('continue').replaceChildren('Continue', make('small', '', ongoing ?? ''));
      $('play').textContent = ongoing ? 'New match' : 'Play';
      $('play').classList.toggle('second', !!ongoing);
      form.elements.against.value = against;
      form.elements.level.value = level;
      ['one', 'two'].forEach((id, i) => { form.elements[id].value = /^Player \d$/.test(names[i]) ? '' : names[i]; });
      chosen();
      sheet('start');
      $(ongoing ? 'continue' : 'play').focus();
    },
    help,
    closeSheets: () => sheet(null),
    // Whose turn it is, large, for a moment; it blocks nothing. No title takes it away.
    banner(player, title, text = '') {
      clearTimeout(bannerTimer);
      const box = $('banner'), long = text ? 2600 : 1600;
      box.hidden = true;
      if (!title) return;
      box.querySelector('.face').replaceWith(faces[player].cloneNode(true));
      box.querySelector('h2').textContent = title;
      box.querySelector('p').textContent = text;
      box.style.setProperty('--long', `${long}ms`);
      void box.offsetWidth; // so the movement starts again
      box.hidden = false;
      bannerTimer = setTimeout(() => { box.hidden = true; }, long);
    },
    theirs(yes) { $('hud').classList.toggle('theirs', yes); }, // the agent plays: the cue is not yours
    padOpen: () => !$('pad').hidden,
    closePad: () => showPad(false),
    power(p) { $('power').style.setProperty('--p', p); },
    spin(side, top) {
      for (const d of dots) { d.style.setProperty('--s', side); d.style.setProperty('--t', top); }
      $('effect').textContent = effectOf(side, top);
    },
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
