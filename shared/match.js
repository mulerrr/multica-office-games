// One match after another on a small table: turns, pulling back to shoot, the agent, the sheets and
// the save. What is played comes from the game (karambol/main.js, tepuk-bola/main.js):
//   title, steps, stage (for makeStage), Thinker, choose
//   newMatch(starter), setUp(match) -> world, after(match, world) -> { match, world } once all is still
//   ready(world, match)                 before a turn
//   grab(world, match, p, near) -> disc the player may pull, or null; slide(world, match, p): a press elsewhere
//   shot(match, disc, dx, dz, power) -> shot; start(world, match, shot); way(match, shot) -> { id, dx, dz, power }
//   lay(world, match, shot)             the agent's shot, before it is played
//   tick(world), done(world), walls, full: metres of a full pull, reach: { easy, normal, hard }
//   dress(stage) -> { place(world, dt, rolling) -> still moving, face(id, dx, dz), mark(world, match, mine, held), event(e) }
// and, for a game that is not only flat discs:
//   still(world), step: seconds a tick; aimer(board): instead of the shared one; aim(world, match, dx, dz): while pulling
//   kinds: [{ id, name }] of shots to choose from, then shot(match, disc, dx, dz, power, kind) gets the one chosen
//   follow(world, match, player, still, dt, last) -> { x, z, angle, moved }: what the table view follows; still: do not move now
//   rules: a number, higher when matches and lessons from before no longer fit
//   shows(match), news(match, names), end(match, names), what(match, world) -> people's reaction or null
import { connect } from './office.js';
import * as flat from './discs.js';
import { makeAimer } from './aimer.js';
import { makeHud, turnOf } from './hud.js';
import { makeStage } from './stage.js';
import { setMuted, sounds, wake } from '../billiards/sound.js';

const SAVE = 1; // the shape of what is saved
const LEAST = 0.06; // a pull shorter than this is no shot
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

export function play(game) {
  const still = game.still ?? flat.still, STEP = game.step ?? flat.STEP, rules = game.rules ?? 1;
  const office = connect(start);

  async function start({ opponent, watchers, save, look: sent }) {
    const stage = await makeStage({ ...game.stage, opponent, watchers, sent }), { canvas, people } = stage;
    const pieces = game.dress(stage), aimer = game.aimer?.(stage.board) ?? makeAimer(stage.board, game.width);
    const old = save?.v === SAVE ? save : {};
    let view = old.view === 'top' ? 'top' : 'table', muted = !!old.muted, fits = (old.rules ?? 1) === rules, kept = fits ? old.game ?? null : null;
    let seen = !!old.seen && fits, last = { against: 'agent', level: 'normal', names: ['Player 1', 'Player 2'], ...old.last };
    let { against, level } = last, names = [];
    let world, match, playing = false, paused = true, told = null; // told: whose turn the last banner said
    let mode = 'aim'; // aim, roll, over; the agent: think, lean
    let kind = game.kinds?.[0].id;
    let held = null, sliding = false, pull = null; // the disc being pulled; { dx, dz, power }
    let near = null; // what the camera follows
    let asked = 0, plan = null, waited = 0, wait = 0, owed = 0;

    const mine = () => against === 'two' || match.turn === 0;
    const seatOf = () => (against === 'two' ? match.turn : 0);
    const hud = makeHud({
      title: game.title, steps: game.steps(), agent: opponent, kinds: game.kinds,
      on: {
        view: look, menu,
        kind(k) { pick(k); canvas.focus(); },
        again() { playing = true; begin(1 - match.starter); canvas.focus(); },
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
        mute() { muted = !muted; setMuted(muted); hud.muted(muted); keep(); },
      },
    });

    function look(v) { view = v; hud.view(v); letGo(); keep(); stage.redraw(); canvas.focus(); }
    function pick(k) { if (mode !== 'aim' || paused) return; kind = k; hud.kind(k, true); if (pull && held) pull = { ...pull, shot: game.shot(match, held, pull.dx, pull.dz, pull.power, k) }; stage.redraw(); }
    function pause() { paused = true; letGo(); hud.banner(0, ''); }
    function proceed() { paused = false; told = null; hud.closeSheets(); announce(); stage.redraw(); canvas.focus(); }
    function menu() {
      if (mode === 'over') { playing = false; hud.end(null); }
      pause();
      hud.start({ ...last, ongoing: playing ? `${names.join(' – ')}${against === 'agent' ? `, ${level}` : ''}` : null });
    }
    function learn(then) { // the first time, how to play comes before the first shot
      if (seen) then();
      else hud.help(() => { seen = true; then(); keep(); });
    }
    function announce() {
      if (paused || match.winner !== null || told === match.turn) return;
      told = match.turn;
      hud.banner(match.turn, turnOf(names[match.turn]), game.news(match, names));
    }
    // Saved between shots; leaving while things slide goes back to before the shot.
    function keep() {
      if (match.winner !== null || !playing) kept = null;
      else if (mode === 'aim' || mode === 'think') kept = { match, against, level, names, discs: world.discs.map((d) => [d.x, d.z, d.on ? 1 : 0]) };
      office.save({ v: SAVE, rules, view, muted, seen, last, game: kept });
    }

    function begin(starter) {
      match = { ...game.newMatch(starter), starter }; told = null;
      world = game.setUp(match);
      open();
    }
    function resume(old) {
      match = old.match; told = null; playing = true;
      against = old.against === 'two' ? 'two' : 'agent'; level = ['easy', 'normal', 'hard'].includes(old.level) ? old.level : 'normal';
      names = against === 'two' ? old.names : ['You', opponent.name];
      world = game.setUp(match);
      if (old.discs.length !== world.discs.length || !old.discs.flat().every(Number.isFinite)) throw new Error('not a board');
      world.discs.forEach((d, i) => { [d.x, d.z] = old.discs[i]; d.on = !!old.discs[i][2]; });
      open();
    }
    function open() { hud.end(null); hud.news(''); hud.players(names, against === 'agent'); next(); pieces.place(world, 9, false); }

    function next() {
      letGo();
      game.ready(world, match);
      mode = mine() ? 'aim' : 'think';
      hud.news(match.turn === match.last?.by ? game.news(match, names) : ''); // when the turn changes, the banner says it
      hud.kind(kind, mode === 'aim');
      if (mode === 'think') ask();
      show(); keep(); announce(); stage.redraw();
    }
    function show() {
      hud.match(match.winner === null ? match.turn : null, match.winner !== null ? 'Match over' : turnOf(names[match.turn]), game.shows(match));
      pieces.mark(world, match, mode === 'aim', held);
    }

    // ---- the agent
    let thinker = null;
    function ask() {
      const id = ++asked, answer = (shot) => { if (id === asked) plan = { shot }; };
      plan = null; waited = 0; wait = match.last?.by === match.turn ? 0.9 : 1.7; // time to read the banner
      const question = { id, world: { discs: world.discs, events: [], time: 0 }, match, level };
      const here = (why) => { console.warn('The opponent thinks inside the game:', why); thinker = false; setTimeout(() => answer(game.choose(question.world, match, level))); };
      if (thinker === false) { here('no worker'); return; }
      try {
        thinker ??= new game.Thinker();
        thinker.onmessage = ({ data }) => { if (data.id === asked) answer(data.shot); };
        thinker.onerror = (e) => here(e.message);
        thinker.postMessage(question);
      } catch (e) { here(e); }
    }
    function agent(dt) {
      waited += dt;
      if (mode === 'think') {
        if (!plan || waited < wait) return;
        game.lay(world, match, plan.shot);
        plan.way = game.way(match, plan.shot);
        mode = 'lean'; waited = 0;
        hud.kind(plan.shot.kind, false);
        people.react('none', 'flick');
      }
      const { id, dx, dz, power } = plan.way;
      pull = { dx, dz, power: power * ease((waited - 0.35) / 0.6), shot: plan.shot };
      held = world.discs.find((d) => d.id === id);
      pieces.face(id, dx, dz);
      game.aim?.(world, match, dx, dz);
      stage.redraw();
      if (waited > 1.15) shoot(plan.shot);
    }

    // ---- the shot
    function shoot(shot) {
      const { id, dx, dz, power } = game.way(match, shot);
      letGo();
      hud.kind(shot.kind, false);
      hud.banner(0, '');
      pieces.face(id, dx, dz);
      game.start(world, match, shot);
      sounds.cue(power * 3);
      mode = 'roll'; owed = 0;
      for (const e of world.events) pieces.event(e);
      pieces.mark(world, match, false, null);
      stage.redraw();
    }
    function roll(dt) {
      const heard = world.events.length;
      for (owed += dt; owed >= STEP && !still(world) && !game.done(world); owed -= STEP) game.tick(world);
      for (const e of world.events.slice(heard)) pieces.event(e);
      stage.redraw();
      if (still(world) || game.done(world)) settle();
    }
    let pausing = 0;
    function settle() { mode = 'settle'; pausing = game.done(world) ? 1.1 : 0.15; } // a goal may sink in
    function finish() {
      const result = game.after(match, world);
      match = result.match; world = result.world;
      const what = game.what(match, names);
      if (match.winner !== null) {
        people.react('cheer', against === 'agent' && match.winner === 0 ? 'sad' : 'cheer');
        sounds.clap(people.watching(), 4);
        mode = 'over';
        hud.news('');
        if (against === 'agent') office.result(match.winner === 0);
        hud.end(game.end(match, names));
        show(); keep(); stage.redraw();
        return;
      }
      if (what) { people.react(what, what === 'clap' && against === 'agent' && match.last.by === 1 ? null : what); if (what === 'clap') sounds.clap(people.watching(), 1.7); }
      next();
    }

    // ---- pulling back
    function letGo() { held = null; sliding = false; pull = null; aimer.hide(); }
    const free = () => mode === 'aim' && !paused && !stage.gliding();
    canvas.addEventListener('pointerdown', (e) => {
      wake();
      if (!free() || e.button !== 0 || held || sliding) return;
      const p = stage.under(e.clientX, e.clientY);
      if (!p) return;
      held = game.grab(world, match, p, e.pointerType === 'mouse' ? 0.012 : 0.03);
      sliding = !held && !!game.slide;
      if (!held && !sliding) return;
      canvas.setPointerCapture(e.pointerId);
      if (sliding) game.slide(world, match, p);
      show(); stage.redraw();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (held && e.buttons & 2) { letGo(); show(); stage.redraw(); return; }
      const p = stage.under(e.clientX, e.clientY);
      if (!p) return;
      if (!held && !sliding) { if (free()) canvas.style.cursor = game.grab(world, match, p, 0.012) ? 'grab' : ''; return; }
      if (mode !== 'aim') return;
      if (sliding) game.slide(world, match, p);
      else {
        const x = held.x - p.x, z = held.z - p.z, far = Math.hypot(x, z), power = Math.min(1, Math.max(0, far - held.r) / game.full);
        const shot = game.shot(match, held, x / far, z / far, power, kind);
        pull = power > LEAST ? { ...game.way(match, shot), power, shot } : null;
        if (pull) { pieces.face(held.id, pull.dx, pull.dz); game.aim?.(world, match, pull.dx, pull.dz); }
      }
      stage.redraw();
    });
    canvas.addEventListener('pointerup', () => {
      if (mode !== 'aim') return;
      if (held && pull) { shoot(game.shot(match, held, pull.dx, pull.dz, pull.power, kind)); return; }
      if (!held && !sliding) return;
      letGo(); show(); keep(); stage.redraw();
    });
    const drop = () => { if (mode === 'aim' && (held || sliding)) { letGo(); show(); stage.redraw(); } };
    canvas.addEventListener('pointercancel', drop);
    canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); drop(); });
    addEventListener('blur', drop);
    addEventListener('keydown', (e) => {
      if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'v' && !e.repeat) look(view === 'top' ? 'table' : 'top');
      const k = game.kinds?.[Number(e.key) - 1];
      if (k) pick(k.id);
      const side = (e.key === 'ArrowRight') - (e.key === 'ArrowLeft');
      if (side && game.nudge && free() && !held) { e.preventDefault(); game.nudge(world, match, side * (e.shiftKey ? 0.001 : 0.006)); stage.redraw(); }
    });

    hud.view(view); hud.muted(muted); setMuted(muted);
    const fresh = () => { ({ against, level } = last); names = against === 'two' ? last.names : ['You', opponent.name]; playing = false; begin(0); };
    try { if (kept) resume(kept); else fresh(); } catch (e) { console.warn('The saved match could not be read:', e); fresh(); }
    document.getElementById('loading').remove();
    menu();
    stage.run((dt) => {
      if (!paused) {
        if (mode === 'think' || mode === 'lean') agent(dt);
        if (mode === 'settle') { pausing -= dt; if (pausing <= 0) finish(); }
        if (mode === 'roll') roll(dt);
      }
      if (pieces.place(world, dt, mode === 'roll' || mode === 'settle' || held !== null || sliding)) stage.redraw();
      if (pull && held) aimer.show(world, held, pull.dx, pull.dz, pull.power, { shot: pull.shot, walls: game.walls, full: game.full, reach: mode === 'lean' ? 0 : game.reach[against === 'two' ? 'normal' : level] });
      else aimer.hide();
      if (game.follow) { near = game.follow(world, match, seatOf(), held !== null && mode === 'aim', dt, near); if (near.moved) stage.redraw(); }
      return { view: view === 'top' || game.follow || mine() || mode === 'over' ? view : 'watch', player: seatOf(), look: game.look(world), near };
    });
    // for the browser checks, not in the built game
    if (import.meta.env.DEV) {
      window.game = {
        stage, state: () => ({ mode, paused, against, level, names, match, pull, view, discs: world.discs.map((d) => ({ ...d })), ...stage.info() }),
        load(saved) { resume(saved); proceed(); },
      };
    }
  }
}
