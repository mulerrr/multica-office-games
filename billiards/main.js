// Billiards: one match after another. This file runs the turns; the physics, the rules and the
// pictures each have their own.
import '@fontsource/lilita-one/latin-400.css';
import './style.css';
import * as THREE from 'three';
import { connect } from '../shared/office.js';
import * as P from './physics.js';
import { afterShot, cleared, newMatch, targets } from './rules.js';
import { makeTable } from './table.js';
import { makeRoom } from './room.js';
import { makeBalls } from './balls.js';
import { liftOf, makeAim } from './aim.js';
import { makeViews } from './views.js';
import { connectControls } from './controls.js';
import { endOf, makeHud, newsOf } from './hud.js';
import { setMuted, sounds, wake } from './sound.js';

const SAVE = 1; // the shape of what is saved
const SWING = 0.09; // seconds from letting go to the hit
const office = connect(start);

async function start({ opponent, save }) {
  const canvas = document.getElementById('table');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.02, 30);
  await document.fonts.load('40px "Lilita One"'); // the balls' numbers are painted with it
  const lamps = await makeRoom(renderer, scene);
  scene.add(makeTable());
  const balls = makeBalls(scene), aimer = makeAim(scene), views = makeViews(camera);

  const names = ['You', opponent.name];
  const old = save?.v === SAVE ? save : {};
  let view = old.view === 'top' ? 'top' : 'player', muted = !!old.muted, kept = old.game ?? null;
  let world, match, called = null, before = [];
  // place: the cue ball in hand; call: choose a pocket for the 8; aim; hit: the cue swings; roll; over
  let mode = 'aim';
  let angle = 0, power = 0, swing = 0, spin = { side: 0, top: 0 };
  let spot = null, hover = null; // the cue ball in hand; the pocket under the mouse
  let pointer = null, offset = 0; // aiming from above: the last point, and how far fine aiming has moved from it
  let from = { x: 0, z: 0 }; // where the cue ball was hit, for the camera
  let dirty = true, gliding = false, owed = 0;

  const cue = () => world.balls[0];
  const table = () => world.balls.filter((b) => b.on).map((b) => b.n);
  const dir = () => [Math.cos(angle), Math.sin(angle)];
  const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // Placing the ball and choosing a pocket need the whole table in sight.
  const looking = () => (view === 'top' || mode === 'place' || mode === 'call' ? 'top' : mode === 'roll' || mode === 'over' ? 'watch' : 'player');

  const hud = makeHud({
    names, portrait: opponent.portrait,
    on: {
      view: look,
      again() {
        if (mode === 'hit' || mode === 'roll') return;
        begin(match.winner === null ? match.breaker : 1 - match.winner); // the loser breaks
        canvas.focus();
      },
      pocket() { called = null; next(); canvas.focus(); },
      mute() { muted = !muted; setMuted(muted); hud.muted(muted); keep(); },
      spin(side, top) { spin = { side, top }; hud.spin(side, top); dirty = true; },
    },
  });

  function look(v) {
    view = v; hud.view(v);
    pointer = null; offset = 0; power = 0; hud.power(0);
    keep(); dirty = true;
    canvas.focus();
  }

  // Saved between shots; leaving while the balls roll goes back to before the shot.
  function keep() {
    if (match.winner !== null) kept = null;
    else if (mode !== 'hit' && mode !== 'roll') kept = { match, called, balls: world.balls.filter((b) => b.on).map((b) => [b.n, b.x, b.z]) };
    office.save({ v: SAVE, view, muted, game: kept });
  }

  function begin(breaker) {
    match = newMatch(breaker); called = null; spot = null;
    world = P.makeWorld(P.rack());
    balls.reset(world); hud.end(null); hud.news('');
    next();
  }
  function resume(game) {
    const on = new Map(game.balls.map(([n, x, z]) => [n, [x, z]]));
    match = game.match; called = game.called;
    world = P.makeWorld(Array.from({ length: 16 }, (_, n) => ({ ...P.makeBall(n, ...(on.get(n) ?? [0, 0])), on: on.has(n) })));
    balls.reset(world); hud.end(null);
    next();
  }

  // What the player has to do now.
  function next() {
    power = 0; spin = { side: 0, top: 0 }; offset = 0; pointer = null; hover = null;
    hud.power(0); hud.spin(0, 0); hud.closePad();
    if (match.hand) {
      mode = 'place';
      if (!spot) {
        spot = { x: -P.SPOT, z: 0 };
        while (!P.isFree(world, spot.x, spot.z)) spot = { x: (Math.random() - 0.5) * 2, z: Math.random() - 0.5 };
      }
      Object.assign(cue(), P.makeBall(0, spot.x, spot.z));
      balls.place(world);
      hud.news(`${newsOf(match, names)} Choose where it goes.`.trim(), true);
    } else if (cleared(match, table()) && called === null) {
      mode = 'call';
      hud.news('Choose the pocket for the 8.', true);
    } else {
      mode = 'aim';
      face();
    }
    show(); keep(); dirty = true;
  }
  function show() {
    const turn = match.winner !== null ? 'Match over' : match.turn === 0 ? 'Your turn' : `${names[1]}'s turn`;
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
    if (match.last.eight === 'respot') { P.putOnSpot(world, 8); balls.place(world); }
    hud.news(match.winner === null ? newsOf(match, names) : '');
    if (match.winner === null) { next(); return; }
    mode = 'over';
    hud.end(endOf(match, names));
    show(); keep();
  }

  // ---- what the mouse means
  const ray = new THREE.Raycaster(), mark = new THREE.Vector2(), cloth = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spotted = new THREE.Vector3();
  const onCloth = (x, y) => {
    ray.setFromCamera(mark.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    return ray.ray.intersectPlane(cloth, spotted);
  };
  const cancel = () => { if (mode === 'aim') { power = 0; hud.power(0); dirty = true; } };
  const controls = connectControls(canvas, hud.strip, {
    mode: () => (gliding ? 'wait' : mode === 'place' || mode === 'call' ? 'pick' : mode),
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
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'v' && !e.repeat && !e.ctrlKey && !e.metaKey) look(view === 'top' ? 'player' : 'top'); });

  // ---- drawing: only when something changed
  const sharp = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.25), 1, 0.75]; // less sharp when a PC cannot keep up
  let level = 0, slow = 0;
  function size() {
    renderer.setPixelRatio(sharp[level]);
    renderer.setSize(innerWidth, innerHeight, false);
    dirty = true;
  }
  addEventListener('resize', size);
  size();
  function pace(ms) {
    slow = ms > 24 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 45 || level === sharp.length - 1) return;
    level += 1; slow = 0;
    if (level === 2) for (const l of lamps) { l.shadow.mapSize.set(1024, 1024); l.shadow.map?.dispose(); l.shadow.map = null; }
    size();
  }

  let then = performance.now(), busy = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const passed = now - then, dt = Math.min(0.05, passed / 1000);
    then = now;
    if (busy && passed < 250) pace(passed);
    controls.tick(dt);

    if (mode === 'hit') {
      swing += dt;
      dirty = true;
      if (swing >= SWING) {
        const [dx, dz] = dir(), speed = 0.25 + (P.MAX_SPEED - 0.25) * power ** 1.7;
        before = table();
        P.strike(world, { dx, dz, speed, ...spin });
        sounds.cue(speed);
        power = 0; hud.power(0);
        mode = 'roll'; owed = 0;
      }
    }
    if (mode === 'roll') {
      const heard = world.events.length;
      for (owed += dt; owed >= P.STEP && !P.still(world); owed -= P.STEP) { P.step(world); balls.roll(world, P.STEP); }
      for (const e of world.events.slice(heard)) {
        if (e.type === 'pot') balls.drop(e);
        sounds[e.type](e.speed);
      }
      balls.place(world);
      dirty = true;
    }
    if (balls.fall(dt)) dirty = true;
    else if (mode === 'roll' && P.still(world)) finish();

    busy = dirty || gliding;
    if (!busy) return;
    dirty = false;
    const c = cue(), [dx, dz] = dir(), aiming = mode === 'aim' || mode === 'hit', want = looking();
    if (aiming) {
      from = { x: c.x, z: c.z };
      // seen along the cue a short pull is plenty; a long one would leave the picture
      const back = (0.02 + power * (want === 'top' ? 0.22 : 0.07)) * (mode === 'hit' ? Math.max(0, 1 - (swing / SWING) ** 2) : 1);
      aimer.show(world, c, dx, dz, { back, ...spin, reach: 0.32, width: want === 'top' ? 0.006 : 0.009 });
    } else aimer.hide();
    aimer.pockets(mode === 'call' ? hover ?? 'all' : called);
    aimer.hand(mode === 'place' ? c : null, mode === 'place' && P.isFree(world, c.x, c.z));
    gliding = views.update(dt, want, { c: from, dx, dz, lift: aiming ? liftOf(world, c, dx, dz) : 0 });
    renderer.render(scene, camera);
  }

  hud.view(view); hud.muted(muted); setMuted(muted);
  try { if (kept) resume(kept); else begin(0); } catch (e) { console.warn('The saved match could not be read:', e); begin(0); }
  document.getElementById('loading').remove();
  canvas.focus();
  requestAnimationFrame(frame);
  // for the browser checks, not in the built game
  if (import.meta.env.DEV) {
    window.game = {
      camera, load: resume,
      state: () => ({ mode, view, angle, power, match, called, gliding, level, busy, balls: world.balls.map((b) => ({ ...b })), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
      aim(a) { angle = a; dirty = true; },
    };
  }
}
