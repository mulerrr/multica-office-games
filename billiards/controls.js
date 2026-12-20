// Mouse, touch and keys, turned into: turn the aim, point somewhere, pull the cue back, let go.
const FULL = 260; // pixels of pulling for full power
const EDGE = 36; // in the player view the aim keeps turning while the mouse rests this near a side
const between = (v) => Math.max(0, Math.min(1, v));

// game: { mode(), view(), turn(radians), point(x, y, fine), backwards(), pull(0..1), shoot(), cancel(), pick(x, y, done) }
// mode() is 'aim' when a shot can be taken, 'pick' when a place on the table is asked for.
export function connectControls(canvas, strip, game) {
  const held = new Set();
  let mouse = null, press = null, start = null; // start: where a drag on the power strip began

  canvas.addEventListener('pointermove', (e) => {
    const moved = mouse ? e.clientX - mouse.x : 0, touch = e.pointerType !== 'mouse';
    mouse = { x: e.clientX, y: e.clientY, touch };
    if (game.mode() === 'pick') { game.pick(e.clientX, e.clientY, false); return; }
    if (press?.pulling) {
      const [bx, by] = game.backwards(); // on screen, away from the shot
      game.pull(between(((e.clientX - press.x) * bx + (e.clientY - press.y) * by - 6) / press.full));
      return;
    }
    if (game.mode() !== 'aim' || start !== null || (touch && !press)) return;
    if (game.view() === 'player') game.turn(moved * 0.0016 * (e.shiftKey ? 0.12 : 1));
    else game.point(e.clientX, e.clientY, e.shiftKey);
  });

  canvas.addEventListener('pointerdown', (e) => {
    const { clientX: x, clientY: y } = e, touch = e.pointerType !== 'mouse';
    mouse = { x, y, touch };
    if (press || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    if (game.mode() === 'pick') { press = { picking: true }; game.pick(x, y, false); return; }
    if (game.mode() !== 'aim') return;
    if (touch) { // a finger aims; the strip shoots
      press = { aiming: true };
      if (game.view() === 'top') game.point(x, y, false);
      return;
    }
    const [bx, by] = game.backwards();
    const room = Math.min(bx > 0.2 ? (innerWidth - x) / bx : bx < -0.2 ? x / -bx : Infinity, by > 0.2 ? (innerHeight - y) / by : by < -0.2 ? y / -by : Infinity);
    press = { pulling: true, x, y, full: Math.max(80, Math.min(FULL, room - 16)) }; // near the window's edge a shorter pull does
  });
  // A second mouse button while the first is down arrives as a move, or as its own menu event.
  const drop = () => { if (press || start !== null) { press = null; start = null; game.cancel(); } };
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); drop(); });
  canvas.addEventListener('pointermove', (e) => { if (press?.pulling && e.buttons & 2) drop(); });
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('pointerup', (e) => {
    const p = press;
    press = null;
    if (p?.picking && game.mode() === 'pick') game.pick(e.clientX, e.clientY, true);
    if (p?.pulling) game.shoot();
  });
  canvas.addEventListener('pointerleave', () => { if (!press) mouse = null; });

  strip.addEventListener('pointerdown', (e) => {
    if (game.mode() !== 'aim' || e.button !== 0) return;
    start = e.clientY;
    strip.setPointerCapture(e.pointerId);
  });
  strip.addEventListener('pointermove', (e) => { if (start !== null) game.pull(between((e.clientY - start) / (strip.clientHeight * 0.8))); });
  strip.addEventListener('pointerup', () => { if (start !== null) { start = null; game.shoot(); } });
  strip.addEventListener('pointercancel', drop);

  addEventListener('keydown', (e) => { if (e.target.matches?.('input')) return; held.add(e.key); if (e.key.startsWith('Arrow')) e.preventDefault(); });
  addEventListener('keyup', (e) => held.delete(e.key));
  addEventListener('blur', () => { held.clear(); drop(); });

  return {
    // Turning that goes on while a key is held or the mouse rests at the side.
    tick(dt) {
      if (game.mode() !== 'aim' || press?.pulling || start !== null) return;
      const keys = held.has('ArrowRight') - held.has('ArrowLeft');
      if (keys) game.turn(keys * dt * (held.has('Shift') ? 0.04 : 0.25));
      else if (game.view() === 'player' && mouse && !mouse.touch) {
        const side = (mouse.x > innerWidth - EDGE) - (mouse.x < EDGE);
        if (side) game.turn(side * dt * 1.1);
      }
    },
  };
}
