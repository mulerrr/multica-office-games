import './style.css';
import { connect } from '../shared/office.js';
import { setMuted, sounds, wake } from '../billiards/sound.js';
import { makeCourt } from './court.js';
import { make, makeHud } from '../shared/hud.js';
import { steps } from './howto.js';
import { ahead, aim, atRacket, canReturn, clamp, position, readScore, server, shot, winner } from './rally.js';

const $ = (id) => document.getElementById(id);
let court, hud, hitButton, secondView;
const canvas = $('table');

const namesFrom = (names) => [0, 1].map((player) =>
  (typeof names?.[player] === 'string' && names[player].trim().slice(0, 16)) || `Player ${player + 1}`);

const levels = {
  easy: { speed: 1.75, spread: 0.26, pace: 0.06, reach: 0.31 },
  normal: { speed: 2.7, spread: 0.52, pace: 0.35, reach: 0.36 },
  hard: { speed: 4, spread: 0.79, pace: 0.68, reach: 0.4 },
};
const paddles = [0, 0];
const keys = new Set();
const moveKeys = [['ArrowLeft', 'ArrowRight'], ['KeyA', 'KeyD']];
let rival = 'Agent', level = 'normal', muted = false, score = [0, 0];
let against = 'agent', names = namesFrom(), view = 'first';
let active = false, paused = true, ball = null, delay = 0, note = '', swing = 0, reply = 0, agentOffset = 0;
let pointerStart = null;

const local = () => against === 'two';
const playerName = (player) => local() ? names[player] : player === 0 ? 'You' : rival;
const human = (player) => player === 0 || local();
const playing = () => active && !paused;

const office = connect(async ({ opponent, watchers, save, look: sent }) => {
  const agent = { ...opponent, name: opponent?.name || rival };
  rival = agent.name;
  if (save?.v === 1 || save?.v === 2) {
    score = readScore(save.score);
    active = save.v === 1 ? score.some(Boolean) : save.active === true;
    if (Object.hasOwn(levels, save.level)) level = save.level;
    muted = save.muted === true;
    if (save.v === 2) {
      against = save.against === 'two' ? 'two' : 'agent';
      names = namesFrom(save.names);
      if (['first', 'second', 'table'].includes(save.view)) view = save.view;
    }
  }
  try {
    court = await makeCourt({ opponent: agent, watchers, sent });
  } catch (error) {
    console.error(error);
    $('loading').textContent = 'The table could not load.';
    return;
  }
  $('hud').classList.add('pingpong');
  hud = makeHud({
    title: 'Table Tennis', steps, agent,
    on: {
      view(next) { changeView(next === 'top' ? 'table' : 'first'); },
      menu: openMenu,
      help() { pause(); hud.help(resume); },
      proceed: resume,
      play: begin,
      again() { begin({ against, level, names }); },
      mute() { muted = !muted; updateSound(); persist(); },
    },
  });
  hitButton = make('button', 'small wood', 'Serve / Hit');
  hitButton.type = 'button';
  hitButton.id = 'hit';
  hitButton.onclick = () => { hit(0); canvas.focus({ preventScroll: true }); };
  $('hud').querySelector('footer').append(hitButton);
  secondView = make('button', '', 'Player 2');
  secondView.type = 'button';
  secondView.id = 'second-view';
  secondView.onclick = () => changeView('second');
  $('table-view').after(secondView);
  $('loading').hidden = true;
  updateSound();
  updatePlayers();
  openMenu();
  court.run(frame);
});

const persist = () => office.save({
  v: 2, score: active ? score : [0, 0], active, against, names, level, muted, view,
});

function updateSound() {
  setMuted(muted);
  hud.muted(muted);
}

function cameraButtons() {
  $('table-view').textContent = local() ? 'Player 1' : 'Player';
  $('table-view').setAttribute('aria-pressed', view === 'first');
  $('top').setAttribute('aria-pressed', view === 'table');
  secondView.setAttribute('aria-pressed', view === 'second');
  secondView.hidden = !local();
}

function changeView(next) {
  view = next;
  cameraButtons();
  persist();
  canvas.focus({ preventScroll: true });
}

function updatePlayers() {
  hud.players([playerName(0), playerName(1)], !local());
  if (view === 'second' && !local()) view = 'first';
  cameraButtons();
}

function status(news = '') {
  const turn = active ? ball ? 1 - ball.player : server(score) : null;
  const player = turn === null ? '' : playerName(turn);
  const heading = turn === null ? 'Table Tennis'
    : ball ? player === 'You' ? 'Your return' : `${player} returning`
    : player === 'You' ? 'Your serve' : `${player} serves`;
  const shows = score.map((points, index) => {
    const racket = make('i', 'racket');
    racket.style.setProperty('--c', index ? '#519ad0' : '#d34832');
    return { items: [racket, make('b', '', points)], title: `${points} points` };
  });
  hud.match(turn, heading, shows);
  hud.news(news);
}

function pause() {
  paused = true;
  keys.clear();
  hitButton.disabled = true;
}

function openMenu() {
  pause();
  if (!active) score = [0, 0];
  hud.end(null);
  status();
  hud.start({
    ongoing: active ? `${playerName(0)} vs. ${playerName(1)} · ${score.join('–')}` : null,
    against, level, names,
  });
}

function resume() {
  if (!active) { openMenu(); return; }
  wake();
  hud.closeSheets();
  paused = false;
  hitButton.disabled = false;
  if (!ball) awaitServe();
  else status();
  canvas.focus({ preventScroll: true });
}

function begin(choice) {
  ({ against, level, names } = choice);
  score = [0, 0];
  ball = null;
  paddles.fill(0);
  active = true;
  hud.end(null);
  updatePlayers();
  resume();
  persist();
}

function awaitServe(result = '') {
  const who = server(score);
  delay = human(who) ? 0.55 : 1.35;
  note = result;
  status(result);
}

function startShot(player, target, pace, serve = false, x = paddles[player], z) {
  ball = shot(player, x, target, pace, serve, z);
  swing = 0;
  const ready = 1 - player;
  if (!human(ready)) {
    agentOffset = (Math.random() - 0.5) * levels[level].reach;
    reply = (Math.random() * 2 - 1) * levels[level].spread;
  }
  status(local()
    ? `${playerName(ready)} to return · ${ready ? 'W' : 'Space'}`
    : ready === 0 ? 'Move to the marker and hit after the bounce' : `${rival} returning`);
  sounds.cue(0.7 + pace);
}

function hit(player) {
  if (!playing() || !human(player)) return;
  if (ball?.player === 1 - player) swing = 0.14;
  else if (!ball && delay <= 0 && server(score) === player) {
    startShot(player, -paddles[player] * 0.56, 0.18, true);
  }
}

function point(player) {
  ball = null;
  swing = 0;
  score[player]++;
  const won = winner(score);
  active = won === null;
  persist();
  if (active) {
    awaitServe(local() || player === 1 ? `Point for ${playerName(player)}` : 'Your point');
    return;
  }
  pause();
  if (!local()) office.result(won === 0);
  court.react();
  status();
  hud.end([!local() && won === 0 ? 'You win!' : `${playerName(won)} wins`, score.join('–')]);
}

function movePlayer(player, dt) {
  const [left, right] = moveKeys[player];
  const direction = (Number(keys.has(right)) - Number(keys.has(left))) * (view === 'second' ? -1 : 1);
  paddles[player] = clamp(paddles[player] + direction * dt * 3.2, -1.18, 1.18);
}

function step(dt) {
  movePlayer(0, dt);
  const ai = levels[level];
  if (local()) movePlayer(1, dt);
  else {
    const target = ball?.player === 0 ? clamp(atRacket(ball) + agentOffset, -1.18, 1.18) : 0;
    paddles[1] += clamp(target - paddles[1], -ai.speed * dt, ai.speed * dt);
  }
  if (!ball) {
    delay -= dt;
    if (delay > 0) return;
    const who = server(score);
    if (!human(who)) startShot(1, (Math.random() * 2 - 1) * ai.spread, ai.pace * 0.65, true);
    else if (delay + dt >= 0) {
      const next = local() ? `${playerName(who)} · Press ${who ? 'W' : 'Space'} to serve` : 'Press Space or tap to serve';
      status(note ? `${note} · ${next}` : next);
    }
    return;
  }
  const direction = ahead(ball.player);
  const before = position(ball).z * direction;
  ball.time = Math.min(ball.duration, ball.time + dt);
  const now = position(ball);
  const side = now.z * direction;
  const receiver = 1 - ball.player;
  if ((before < ball.landing && side >= ball.landing) || (ball.serve && before < -0.73 && side >= -0.73)) sounds.hit(0.68);
  if (canReturn(ball, paddles[receiver])) {
    if (!human(receiver) && side >= 0.99) {
      startShot(receiver, reply, ai.pace, false, now.x, now.z);
      return;
    }
    if (human(receiver) && swing > 0) {
      const timing = 1 - Math.min(1, Math.abs(side - 1.02) / 0.16);
      startShot(receiver, aim(now.x, paddles[receiver]), 0.18 + timing * 0.58, false, now.x, now.z);
      return;
    }
  }
  if (ball.time >= ball.duration) point(ball.player);
  swing = Math.max(0, swing - dt);
}

canvas.addEventListener('pointerdown', (event) => {
  if (!playing() || !event.isPrimary || event.button !== 0) return;
  paddles[0] = court.move(event.clientX);
  if (event.pointerType === 'mouse') hit(0);
  else {
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (!playing() || !event.isPrimary || (event.pointerType !== 'mouse' && pointerStart?.id !== event.pointerId)) return;
  paddles[0] = court.move(event.clientX);
  if (pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 8) pointerStart.dragged = true;
});
canvas.addEventListener('pointerup', (event) => {
  if (pointerStart?.id !== event.pointerId) return;
  if (!pointerStart.dragged) hit(0);
  pointerStart = null;
});
canvas.addEventListener('lostpointercapture', (event) => {
  if (pointerStart?.id === event.pointerId) pointerStart = null;
});
addEventListener('keydown', (event) => {
  if (!playing() || event.altKey || event.ctrlKey || event.metaKey) return;
  const code = event.code;
  if (moveKeys[0].includes(code) || (local() && moveKeys[1].includes(code))) {
    event.preventDefault();
    keys.add(code);
  } else if (code === 'Space' && (!event.target.closest('button') || event.target === hitButton)) {
    event.preventDefault();
    if (!event.repeat) hit(0);
  } else if (local() && code === 'KeyW' && !event.repeat) hit(1);
});
addEventListener('keyup', (event) => keys.delete(event.code));
addEventListener('blur', () => keys.clear());

function frame(dt) {
  if (playing()) step(Math.min(0.035, dt));
  const receiver = ball ? 1 - ball.player : null;
  const marker = ball && human(receiver)
    ? { x: atRacket(ball), player: receiver, ready: canReturn(ball, paddles[receiver]) }
    : null;
  return { paddles, ball: ball ? position(ball) : null, marker, view };
}
