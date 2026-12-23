// Billiards: one match after another. This file runs the turns; the physics, the rules and the
// pictures each have their own.
import '@fontsource/lilita-one/latin-400.css';
import './style.css';
import * as THREE from 'three';
import { connect } from '../shared/office.js';
import { makeLook } from '../shared/look.js';
import * as P from './physics.js';
import { afterShot, cleared, newMatch, targets } from './rules.js';
import { makeTable } from './table.js';
import { makeRoom } from './room.js';
import { makeBalls } from './balls.js';
import { loadPeople } from './people.js';
import { liftOf, makeAim } from './aim.js';
import { makeViews } from './views.js';
import { connectControls } from './controls.js';
import { endOf, makeHud, newsOf, turnOf } from './hud.js';
import { choose } from './opponent.js';
import Thinker from './thinker.js?worker&inline';
import { setMuted, sounds, wake } from './sound.js';

const SAVE = 1; // the shape of what is saved
const SWING = 0.09; // seconds from letting go to the hit
const REACH = { easy: 0.6, normal: 0.32, hard: 0 }; // how long the lines after the touch are
const speedOf = (power) => 0.25 + (P.MAX_SPEED - 0.25) * power ** 1.7;
const powerOf = (speed) => Math.max(0, Math.min(1, (speed - 0.25) / (P.MAX_SPEED - 0.25))) ** (1 / 1.7);
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const office = connect(start);

async function start({ opponent, watchers, save, look: sent }) {
  const canvas = document.getElementById('table');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.02, 30);
  await document.fonts.load('40px "Lilita One"'); // the balls' numbers are painted with it
  const wear = await makeLook(sent, renderer); // the realistic look, or null
  const lamps = await makeRoom(renderer, scene, wear);
  scene.add(makeTable(wear));
  const balls = makeBalls(scene), aimer = makeAim(scene, wear), views = makeViews(camera);
  const people = await loadPeople(scene, undefined, wear);
  const known = (id) => people.names.includes(id), someone = [...people.names].sort(() => Math.random() - 0.5);
  const rival = known(opponent.character) ? opponent.character : someone[0];
  people.cast(rival, [...new Set(watchers?.filter(known) ?? someone)].filter((id) => id !== rival)); // an older office names nobody

  const old = save?.v === SAVE ? save : {};
  let view = old.view === 'top' ? 'top' : 'player', muted = !!old.muted, kept = old.game ?? null;
  // what was chosen last time; against: 'agent', or 'two' people taking turns on this PC
  let seen = !!old.seen, last = { against: 'agent', level: 'normal', names: ['Player 1', 'Player 2'], ...old.last };
  let { against, level } = last, names = [];
  let playing = false, paused = true, told = null; // told: whose turn the last banner said
  let world, match, called = null, before = [];
  // place: the cue ball in hand; call: choose a pocket for the 8; aim; hit: the cue swings; roll; over.
  // The agent: think, then lean: turn the cue to the shot and pull it back.
  let mode = 'aim';
  let angle = 0, power = 0, swing = 0, spin = { side: 0, top: 0 };
  let spot = null, hover = null; // the cue ball in hand; the pocket under the mouse
  let pointer = null, offset = 0; // aiming from above: the last point, and how far fine aiming has moved from it
  let from = { x: 0, z: 0 }; // where the cue ball was hit, for the camera
  let asked = 0, plan = null, waited = 0, wait = 0, turnedFrom = 0; // the agent's shot
  let seat = { c: { x: -P.SPOT, z: 0 }, dx: 1, dz: 0 }; // the shot to watch, for the camera
  let rolled = 0, near = false; // seconds the balls roll; did one almost go in?
  let dirty = true, gliding = false, owed = 0;

  const cue = () => world.balls[0];
  const table = () => world.balls.filter((b) => b.on).map((b) => b.n);
  const mine = () => against === 'two' || match.turn === 0; // is the cue in a person's hands?
  const dir = () => [Math.cos(angle), Math.sin(angle)];
  const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Placing the ball and choosing a pocket need the whole table in sight.
  const looking = () => (view === 'top' || mode === 'place' || mode === 'call' ? 'top' : mode === 'roll' || mode === 'over' || !mine() ? 'watch' : 'player');

  const hud = makeHud({
    agent: opponent,
    on: {
      view: look,
      again() {
        playing = true;
        begin(1 - match.winner); // the loser breaks
        canvas.focus();
      },
      menu,
      help() { pause(); hud.help(proceed); },
      proceed() { learn(proceed); },
      play(choice) {
        last = choice;
        learn(() => {
          ({ against, level } = choice);
          names = against === 'two' ? choice.names : ['You', opponent.name];
          playing = true;
          begin(0);
          proceed();
        });
      },
      pocket() { called = null; next(); canvas.focus(); },
      mute() { muted = !muted; setMuted(muted); hud.muted(muted); keep(); },
      spin(side, top) { spin = { side, top }; hud.spin(side, top); dirty = true; },
    },
  });

  function look(v) {
    view = v; hud.view(v);
    pointer = null; offset = 0;
    if (mode === 'aim') { power = 0; hud.power(0); }
    keep(); dirty = true;
    canvas.focus();
  }

  // ---- the sheets over the table; the match waits until they are gone
  function pause() { paused = true; hud.closePad(); hud.banner(0, ''); }
  function proceed() { paused = false; told = null; hud.closeSheets(); announce(); dirty = true; canvas.focus(); }
  function menu() {
    if (mode === 'over') { playing = false; hud.end(null); }
    pause();
    hud.start({ ...last, ongoing: playing ? `${names.join(' – ')}${against === 'agent' ? `, ${level}` : ''}` : null });
  }
  // The first time, how to play comes before the first shot.
  function learn(then) {
    if (seen) then();
    else hud.help(() => { seen = true; then(); keep(); });
  }
  // Whose turn it is, when that changed.
  function announce() {
    if (paused || match.winner !== null || told === match.turn) return;
    told = match.turn;
    hud.banner(match.turn, turnOf(names[match.turn]), match.breaking ? 'Break the rack.' : newsOf(match, names));
  }

  // Saved between shots; leaving while the balls roll goes back to before the shot.
  function keep() {
    if (match.winner !== null || !playing) kept = null;
    else if (!['lean', 'hit', 'roll'].includes(mode)) kept = { match, called, against, level, names, balls: world.balls.filter((b) => b.on).map((b) => [b.n, b.x, b.z]) };
    office.save({ v: SAVE, view, muted, seen, last, game: kept });
  }

  function begin(breaker) {
    match = newMatch(breaker); called = null; spot = null; told = null; angle = 0;
    world = P.makeWorld(P.rack());
    people.playing(against === 'agent');
    balls.reset(world); hud.end(null); hud.news('');
    hud.players(names, against === 'agent');
    seat = { c: { x: cue().x, z: cue().z }, dx: 1, dz: 0 };
    next();
  }
  function resume(game) {
    const on = new Map(game.balls.map(([n, x, z]) => [n, [x, z]]));
    match = game.match; called = game.called; spot = null; told = null; playing = true;
    against = game.against ?? 'agent'; level = game.level ?? 'normal';
    names = against === 'two' ? game.names ?? ['Player 1', 'Player 2'] : ['You', opponent.name];
    people.playing(against === 'agent');
    world = P.makeWorld(Array.from({ length: 16 }, (_, n) => ({ ...P.makeBall(n, ...(on.get(n) ?? [0, 0])), on: on.has(n) })));
    balls.reset(world); hud.end(null); hud.news('');
    hud.players(names, against === 'agent');
    const c = cue().on ? { x: cue().x, z: cue().z } : { x: -P.SPOT, z: 0 }, far = Math.hypot(c.x, c.z);
    seat = far > 0.2 ? { c, dx: -c.x / far, dz: -c.z / far } : { c, dx: 1, dz: 0 };
    next();
  }

  // What the player has to do now.
  function next() {
    power = 0; spin = { side: 0, top: 0 }; offset = 0; pointer = null; hover = null;
    hud.power(0); hud.spin(0, 0); hud.closePad();
    hud.theirs(!mine());
    hud.news(match.turn === match.last?.by ? newsOf(match, names) : ''); // when the turn changes, the banner says it
    if (mine()) people.rest(cue().on ? cue() : { x: -P.SPOT, z: 0 });
    if (!mine()) {
      mode = 'think';
      ask();
    } else if (match.hand) {
      mode = 'place';
      if (!spot) {
        spot = { x: -P.SPOT, z: 0 };
        while (!P.isFree(world, spot.x, spot.z)) spot = { x: (Math.random() - 0.5) * 2, z: Math.random() - 0.5 };
      }
      Object.assign(cue(), P.makeBall(0, spot.x, spot.z));
      balls.place(world);
      hud.news('Choose where the cue ball goes.', true);
    } else if (cleared(match, table()) && called === null) {
      mode = 'call';
      hud.news('Choose the pocket for the 8.', true);
    } else {
      mode = 'aim';
      face();
    }
    show(); keep(); announce(); dirty = true;
  }

  // ---- the agent
  let thinker = null;
  function ask() {
    const id = ++asked, question = { id, world: P.copyWorld(world), match, level };
    const answer = (shot) => { if (id === asked) plan = shot; };
    plan = null; waited = 0; wait = match.last?.by === match.turn ? 0.9 : 1.8; // time to read the banner
    const here = (why) => { console.warn('The opponent thinks inside the game:', why); thinker = false; setTimeout(() => answer(choose(question.world, match, level, Math.random, 600))); };
    if (thinker === false) { here('no worker'); return; }
    try {
      thinker ??= new Thinker();
      thinker.onmessage = ({ data }) => { if (data.id === id) answer(data.shot); };
      thinker.onerror = (e) => here(e.message);
      thinker.postMessage(question);
    } catch (e) { here(e); }
  }
  function lean() {
    if (plan.spot) { Object.assign(cue(), P.makeBall(0, plan.spot.x, plan.spot.z)); balls.place(world); }
    match = { ...match, hand: false };
    called = plan.called;
    if (called !== null) hud.news(`${names[1]} plays the 8 into the marked pocket.`);
    spin = { side: plan.side, top: plan.top }; hud.spin(spin.side, spin.top);
    if (looking() !== 'top') angle = plan.angle - 0.04; // they already stand behind the ball
    plan.power = powerOf(plan.speed); plan.turn = turned(plan.angle - angle);
    turnedFrom = angle; waited = 0; mode = 'lean';
  }
  // Walk to the shot. It is watched from across the table, so you see them and all the balls.
  function walk() {
    const c = plan.spot ?? { x: cue().x, z: cue().z }, at = people.go(c, Math.cos(plan.angle), Math.sin(plan.angle));
    const side = Math.abs(at.z) > 0.6 ? -Math.sign(at.z) : c.z > 0 ? -1 : 1, far = innerWidth < innerHeight ? 2.5 : 2.05;
    seat = { eye: [-at.x * 0.15, 0.46 * far, side * far], at: [at.x * 0.28, 0.02, -side * 0.15] };
    plan.walking = true; dirty = true;
  }
  // Walk, wait, turn to the shot, look, pull back, let go.
  function agent(dt) {
    waited += dt;
    if (mode === 'think') {
      if (plan && !plan.walking) walk();
      if (!plan || waited < wait || !people.ready()) return;
      lean();
    }
    const turning = 0.7 + Math.abs(plan.turn) * 0.25;
    angle = turnedFrom + plan.turn * ease(waited / turning);
    power = plan.power * ease((waited - turning - 0.25) / 0.65); hud.power(power);
    dirty = true;
    if (waited > turning + 1) { mode = 'hit'; swing = 0; }
  }
  function show() {
    const turn = match.winner !== null ? 'Match over' : turnOf(names[match.turn]);
    hud.match(match, table(), { turn, canCall: mode === 'aim' && called !== null });
  }
  // Start by facing the nearest ball that may be hit, so nobody has to search for it.
  function face() {
    const c = cue(), may = targets(match, table());
    const far = (b) => Math.hypot(b.x - c.x, b.z - c.z);
    const [b] = world.balls.filter((o) => may.includes(o.n)).sort((p, q) => far(p) - far(q));
    if (b) angle = Math.atan2(b.z - c.z, b.x - c.x);
  }

  function finish() {
    match = afterShot(match, before, P.shotOf(world.events), called);
    called = null; spot = null;
    applaud();
    if (match.last.eight === 'respot') { P.putOnSpot(world, 8); balls.place(world); }
    if (match.winner === null) { next(); return; }
    mode = 'over';
    hud.news(''); hud.theirs(false);
    if (mine()) seat = { eye: [-1.25, 0.72, 0], at: [1.9, 0.12, 0.1] }; // up from the table, to the people who cheer
    if (against === 'agent') office.result(match.winner === 0);
    hud.end(endOf(match, names));
    show(); keep();
  }

  // What the people make of a shot, once it is over. A ball going in they see at once.
  function applaud() {
    const { foul } = match.last, agentPlays = against === 'agent';
    if (match.winner !== null) {
      people.react('cheer', agentPlays && match.winner === 0 ? 'sad' : 'cheer');
      sounds.clap(people.watching(), 4);
    } else if ((foul && foul !== 'potted-cue') || (near && !match.last.potted.length)) people.react('oh');
  }
  function dropped(ball) {
    if (ball === 0) { people.react('oh'); return; }
    people.react('clap', !mine() ? null : against === 'agent' ? 'tap' : 'clap');
    sounds.clap(people.watching(), 1.7);
  }

  // ---- what the mouse means
  const ray = new THREE.Raycaster(), mark = new THREE.Vector2(), cloth = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spotted = new THREE.Vector3();
  const onCloth = (x, y) => {
    ray.setFromCamera(mark.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    return ray.ray.intersectPlane(cloth, spotted);
  };
  const cancel = () => { if (mode === 'aim') { power = 0; hud.power(0); dirty = true; } };
  hud.strip.addEventListener('pointerdown', () => hud.closePad()); // before the controls look at it
  const controls = connectControls(canvas, hud.strip, {
    mode: () => (gliding || paused || hud.padOpen() || !mine() ? 'wait' : mode === 'place' || mode === 'call' ? 'pick' : mode),
    view: () => view,
    turn(a) { angle = turned(angle + a); pointer = null; offset = 0; dirty = true; },
    // Aim at the point under the mouse. With fine the aim follows slowly, and goes on from there.
    point(x, y, fine) {
      const p = onCloth(x, y), c = cue();
      if (!p || Math.hypot(p.x - c.x, p.z - c.z) < P.R) return;
      const to = Math.atan2(p.z - c.z, p.x - c.x);
      if (pointer) offset = fine ? turned(offset - turned(to - pointer.to) * 0.9) : offset * Math.exp(-Math.hypot(x - pointer.x, y - pointer.y) / 50);
      pointer = { to, x, y };
      angle = turned(to + offset);
      dirty = true;
    },
    backwards() {
      if (view === 'player') return [0, 1];
      const [dx, dz] = dir();
      return innerWidth < innerHeight ? [-dz, dx] : [-dx, -dz]; // the table stands upright in a narrow window
    },
    pull(p) { power = p; hud.power(p); hud.closePad(); dirty = true; },
    cancel,
    shoot() {
      if (mode !== 'aim' || power < 0.03) { cancel(); return; }
      wake();
      const [dx, dz] = dir();
      seat = { c: { x: cue().x, z: cue().z }, dx, dz };
      hud.banner(0, '');
      mode = 'hit'; swing = 0; dirty = true;
    },
    pick(x, y, done) {
      const p = onCloth(x, y);
      if (!p) return;
      dirty = true;
      if (mode === 'call') {
        const i = P.nearestPocket(p.x, p.z);
        hover = Math.hypot(p.x - P.POCKETS[i].x, p.z - P.POCKETS[i].z) < 0.2 ? i : null;
        if (!done || hover === null) return;
        called = hover;
      } else {
        const within = (v, m) => Math.max(-m, Math.min(m, v));
        spot = { x: within(p.x, P.HX - P.R), z: within(p.z, P.HZ - P.R) };
        Object.assign(cue(), spot);
        balls.place(world);
        if (!done || !P.isFree(world, spot.x, spot.z)) return;
        match = { ...match, hand: false };
      }
      hud.news('');
      next();
    },
  });
  canvas.addEventListener('pointerdown', () => { hud.closePad(); wake(); });
  const NUDGE = { w: [0, 0.2], s: [0, -0.2], a: [-0.2, 0], d: [0.2, 0] };
  addEventListener('keydown', (e) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase(), nudge = NUDGE[key];
    if (key === 'v' && !e.repeat) look(view === 'top' ? 'player' : 'top');
    if (!nudge || mode !== 'aim') return;
    const side = spin.side + nudge[0], top = spin.top + nudge[1], far = Math.max(1, Math.hypot(side, top));
    spin = { side: side / far, top: top / far }; hud.spin(spin.side, spin.top); dirty = true;
  });

  // ---- drawing: only when something changed
  const sharp = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.25), 1, 0.75]; // less sharp when a PC cannot keep up
  let blur = 0, slow = 0;
  function size() {
    renderer.setPixelRatio(sharp[blur]);
    renderer.setSize(innerWidth, innerHeight, false);
    dirty = true;
  }
  addEventListener('resize', size);
  size();
  function pace(ms) {
    slow = ms > 24 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 45 || blur === sharp.length - 1) return;
    blur += 1; slow = 0;
    if (blur === 2) for (const l of lamps) { l.shadow.mapSize.set(1024, 1024); l.shadow.map?.dispose(); l.shadow.map = null; }
    size();
  }

  let then = performance.now(), busy = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const passed = now - then, dt = Math.max(0, Math.min(0.05, passed / 1000)); // the first frame can be dated before the start
    then = now;
    if (busy && passed < 250) pace(passed);
    controls.tick(dt);

    if (!paused && (mode === 'think' || mode === 'lean')) agent(dt);
    if (!paused && mode === 'hit') {
      swing += dt;
      dirty = true;
      if (swing >= SWING) {
        const [dx, dz] = dir(), speed = speedOf(power);
        before = table();
        P.strike(world, { dx, dz, speed, ...spin });
        sounds.cue(speed);
        power = 0; hud.power(0);
        mode = 'roll'; owed = 0; rolled = 0; near = false;
      }
    }
    if (!paused && mode === 'roll') {
      const heard = world.events.length;
      for (owed += dt; owed >= P.STEP && !P.still(world); owed -= P.STEP) { P.step(world); balls.roll(world, P.STEP); }
      for (const e of world.events.slice(heard)) {
        if (e.type === 'pot') { balls.drop(e); dropped(e.ball); }
        if (e.type === 'cushion' && e.ball && before.length < 16) { // in the jaws of a pocket, but not in
          const b = world.balls[e.ball], p = P.POCKETS[P.nearestPocket(b.x, b.z)];
          near ||= Math.hypot(b.x - p.x, b.z - p.z) < 0.12;
        }
        sounds[e.type](e.speed);
      }
      balls.place(world);
      rolled += dt;
      if (rolled > 0.5) people.lower();
      dirty = true;
    }
    if (balls.fall(dt)) dirty = true;
    else if (!paused && mode === 'roll' && P.still(world)) finish();

    const c = cue(), want = looking();
    if (people.update(dt, { look: c.on ? c : { x: 0, z: 0 }, eye: camera.position, away: want === 'top' })) { dirty = true; if (lamps.sun) lamps.sun.shadow.needsUpdate = true; }
    busy = dirty || gliding;
    if (!busy) return;
    dirty = false;
    const [dx, dz] = dir(), aiming = mode === 'aim' || mode === 'lean' || mode === 'hit';
    if (aiming) {
      from = { x: c.x, z: c.z };
      // seen along the cue a short pull is plenty; a long one would leave the picture
      const back = (0.02 + power * (want === 'player' ? 0.07 : 0.22)) * (mode === 'hit' ? Math.max(0, 1 - (swing / SWING) ** 2) : 1);
      aimer.show(world, c, dx, dz, { back, ...spin, reach: !mine() ? null : REACH[against === 'two' ? 'normal' : level], width: want === 'top' ? 0.006 : 0.009 });
      if (!mine() && want !== 'top') { people.aim(aimer.cue); aimer.cue.visible = false; } // it is in their hands
    } else aimer.hide();
    aimer.pockets(mode === 'call' ? hover ?? 'all' : called);
    aimer.hand(mode === 'place' ? c : null, mode === 'place' && P.isFree(world, c.x, c.z));
    gliding = views.update(dt, want, { seat, c: from, dx, dz, lift: aiming ? liftOf(world, c, dx, dz) : 0 });
    renderer.render(scene, camera);
  }

  hud.view(view); hud.muted(muted); setMuted(muted);
  const fresh = () => { ({ against, level } = last); names = against === 'two' ? last.names : ['You', opponent.name]; playing = false; begin(0); };
  try { if (kept) resume(kept); else fresh(); } catch (e) { console.warn('The saved match could not be read:', e); fresh(); }
  document.getElementById('loading').remove();
  menu();
  requestAnimationFrame(frame);
  // for the browser checks, not in the built game
  if (import.meta.env.DEV) {
    window.game = {
      camera, people, load(game) { resume(game); proceed(); },
      state: () => ({ paused, against, names, spin, plan, blur, mode, view, angle, power, match, called, gliding, level, busy, balls: world.balls.map((b) => ({ ...b })), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
      aim(a) { angle = a; dirty = true; },
    };
  }
}
