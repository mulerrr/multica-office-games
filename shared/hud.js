// What is on screen around a small table: the two players, whose turn it is, and the sheets.
// The looks are those of billiards (billiards/style.css).
import '@fontsource/lilita-one/latin-400.css';
import '../billiards/style.css';
import './hud.css';

const PAGE = (title, kinds, sides) => `
  <header><div class="who wood" id="who0"></div><p class="turn wood" id="turn" role="status"></p><div class="who right wood" id="who1"></div></header>
  <p class="news" id="news" role="status"></p>
  <footer>
    <div class="views wood" role="group" aria-label="View"><button id="table-view">Table</button><button id="top">Top</button></div>
    <button class="small wood" id="menu">Menu</button>
    <button class="small wood" id="help" aria-label="How to play" title="How to play">?</button>
    <button class="small wood" id="mute"></button>
    ${kinds ? `<div class="views kinds wood" id="kinds" role="group" aria-label="Kind of kick">${kinds.map(({ id, name, title: t }, i) => `<button data-kind="${id}" title="${t} (${i + 1})">${name}</button>`).join('')}</div>` : ''}
  </footer>
  <div class="end wood" id="end" role="alert" hidden><h1></h1><p></p><div><button id="rematch">Play again</button><button id="change">Menu</button></div></div>
  <div class="banner wood" id="banner" role="status" hidden><span class="face"></span><div><h2></h2><p></p></div></div>
  <div class="sheet" id="start" hidden><form class="wood" role="dialog" aria-modal="true" aria-labelledby="start-title">
    <h1 id="start-title">${title}</h1>
    <button type="button" class="main" id="continue"></button>
    <fieldset class="rivals"><legend>Who do you play with?</legend>
      <label><input type="radio" name="against" value="agent"><span class="face"></span><b id="rival"></b><small>Your agent plays against you</small></label>
      <label><input type="radio" name="against" value="two"><span class="face">2</span><b>A coworker</b><small>Take turns on this PC</small></label>
    </fieldset>
    <fieldset class="levels" id="levels"><legend>How good is your agent?</legend>
      ${['Easy', 'Normal', 'Hard'].map((l) => `<label><input type="radio" name="level" value="${l.toLowerCase()}"><span>${l}</span></label>`).join('')}
    </fieldset>
    ${sides ? `<fieldset class="levels" id="sides"><legend>Your colour</legend>
      ${['Random', 'White', 'Black'].map((l) => `<label><input type="radio" name="side" value="${l.toLowerCase()}"><span>${l}</span></label>`).join('')}
    </fieldset>` : ''}
    <fieldset class="names" id="names"><legend>Names</legend>
      <input name="one" maxlength="16" placeholder="Player 1" aria-label="First player" autocomplete="off">
      <input name="two" maxlength="16" placeholder="Player 2" aria-label="Second player" autocomplete="off">
    </fieldset>
    <button type="button" class="main" id="play">Play</button>
    <button type="button" class="plain" id="start-help">How to play</button>
  </form></div>
  <div class="sheet" id="howto" hidden><div class="wood" role="dialog" aria-modal="true" aria-labelledby="howto-title">
    <small id="howto-count"></small><h1 id="howto-title"></h1><div id="howto-art"></div><p id="howto-text" aria-live="polite"></p>
    <div class="row"><button class="plain" id="howto-back">Back</button><button class="plain" id="howto-skip">Skip</button><button class="main" id="howto-next"></button></div>
  </div></div>`;

const $ = (id) => document.getElementById(id);
export const make = (tag, className, text) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};
export const isYou = (name) => name === 'You';
export const turnOf = (name) => (isYou(name) ? 'Your turn' : `${name}'s turn`);

// steps: [{ title, text, art }]. agent: { name, portrait }. on: { view(v), again(), mute(), menu(), help(),
// proceed(), play({ against, level, names }) }
// sides: the start sheet also asks which colour you play against the agent (chess).
export function makeHud({ title, steps, agent, kinds, sides, on }) {
  const root = $('hud');
  root.innerHTML = PAGE(title, kinds, sides);
  const faceOf = (name, isAgent) => (isAgent && agent.portrait
    ? Object.assign(make('img', 'face'), { src: agent.portrait, alt: '' })
    : make('span', 'face', name.match(/^Player (\d)$/)?.[1] ?? [...name][0]));
  let plates = [], faces = [];

  const form = $('start').querySelector('form'), behind = [...root.children].filter((e) => !e.matches('.sheet'));
  const sheet = (id) => {
    for (const e of root.querySelectorAll('.sheet')) e.hidden = e.id !== id;
    for (const e of behind) e.inert = !!id;
  };
  const choice = () => {
    const d = new FormData(form);
    return { against: d.get('against'), level: d.get('level'), names: [d.get('one').trim() || 'Player 1', d.get('two').trim() || 'Player 2'], ...(sides ? { side: d.get('side') ?? 'random' } : {}) };
  };
  const chosen = () => { const two = choice().against === 'two'; $('levels').hidden = two; $('names').hidden = !two; if (sides) $('sides').hidden = two; };
  $('rival').textContent = agent.name;
  $('start').querySelector('.face').replaceWith(faceOf(agent.name, true));
  form.addEventListener('change', chosen);
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); on.play(choice()); } });

  let page = 0, after = null;
  function turnTo(i) {
    page = i;
    const step = steps[i], end = i === steps.length - 1;
    $('howto-count').textContent = `How to play: ${i + 1} of ${steps.length}`;
    $('howto-title').textContent = step.title;
    $('howto-text').textContent = step.text;
    $('howto-art').innerHTML = step.art;
    $('howto-back').hidden = i === 0;
    $('howto-skip').hidden = end;
    $('howto-next').textContent = end ? 'Got it' : 'Next';
  }
  const help = (then) => { after = then; turnTo(0); sheet('howto'); $('howto-next').focus(); };
  const helped = () => { sheet(null); after(); };
  for (const [id, act] of Object.entries({
    'table-view': () => on.view('table'), top: () => on.view('top'), rematch: on.again, mute: on.mute,
    menu: on.menu, change: on.menu, help: on.help, continue: on.proceed, play: () => on.play(choice()),
    'start-help': () => help(() => { sheet('start'); $('start-help').focus(); }),
    'howto-back': () => turnTo(page - 1), 'howto-skip': helped, 'howto-next': () => (page === steps.length - 1 ? helped() : turnTo(page + 1)),
  })) $(id).addEventListener('click', act);

  const kindButtons = [...root.querySelectorAll('[data-kind]')];
  for (const b of kindButtons) b.addEventListener('click', () => on.kind(b.dataset.kind));

  let timer = 0, bannerTimer = 0;
  root.hidden = false;
  return {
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
    // turn: a player, or null when it is over; shows: for each player { items: elements, title }
    match(turn, words, shows) {
      plates.forEach(({ box, left }, p) => {
        box.classList.toggle('on', turn === p);
        left.replaceChildren(...shows[p].items);
        left.title = shows[p].title;
      });
      $('turn').textContent = words;
    },
    // ongoing: the match that can go on, in a few words, or null. The rest is what was chosen last time.
    start({ ongoing, against, level, names, side = 'random' }) {
      $('continue').hidden = !ongoing;
      $('continue').replaceChildren('Continue', make('small', '', ongoing ?? ''));
      $('play').textContent = ongoing ? 'New match' : 'Play';
      $('play').classList.toggle('second', !!ongoing);
      form.elements.against.value = against;
      form.elements.level.value = level;
      if (sides) form.elements.side.value = side;
      ['one', 'two'].forEach((id, i) => { form.elements[id].value = /^Player \d$/.test(names[i]) ? '' : names[i]; });
      chosen();
      sheet('start');
      $(ongoing ? 'continue' : 'play').focus();
    },
    help,
    closeSheets: () => sheet(null),
    // Large, for a moment; it blocks nothing. No title takes it away.
    banner(player, words, text = '') {
      clearTimeout(bannerTimer);
      const box = $('banner'), long = text ? 2600 : 1600;
      box.hidden = true;
      if (!words) return;
      box.querySelector('.face').replaceWith(faces[player].cloneNode(true));
      box.querySelector('h2').textContent = words;
      box.querySelector('p').textContent = text;
      box.style.setProperty('--long', `${long}ms`);
      void box.offsetWidth; // so the movement starts again
      box.hidden = false;
      bannerTimer = setTimeout(() => { box.hidden = true; }, long);
    },
    view(v) { $('table-view').setAttribute('aria-pressed', v !== 'top'); $('top').setAttribute('aria-pressed', v === 'top'); },
    // the kind of shot chosen, and whether the player may choose now
    kind(k, free) { for (const b of kindButtons) { b.setAttribute('aria-pressed', b.dataset.kind === k); b.disabled = !free; } },
    muted(m) { $('mute').textContent = m ? 'Sound off' : 'Sound on'; },
    news(text) {
      clearTimeout(timer);
      $('news').textContent = text;
      if (text) timer = setTimeout(() => { $('news').textContent = ''; }, 4500);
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
