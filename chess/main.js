// Chess at the office's board-game table.
import { connect } from '../shared/office.js';
import { makeHud } from '../shared/hud.js';
import { makeStage } from '../shared/stage.js';
import { START, fromFen } from './engine.js';
import { makePieces } from './pieces.js';
import kit from './assets/room.glb?url';

export const STAGE = {
  kit, height: 0.772, size: [0.56, 0.56],
  places: { rival: [0, -0.9], seats: [[1.15, -0.6], [-1.15, -0.6], [1.25, 0.45], [-1.25, 0.45]] },
  seat(side, tall) {
    const s = side === 0 ? 1 : -1;
    return tall ? { eye: [0, 0.95, 0.72 * s], at: [0, 0, 0.03 * s], fov: 50 } : { eye: [0, 0.58, 0.6 * s], at: [0, 0, 0.02 * s], fov: 44 };
  },
  spin: (side) => (side === 0 ? 0 : Math.PI),
};

connect(async ({ opponent, watchers }) => {
  const stage = await makeStage({ ...STAGE, opponent, watchers });
  const pieces = makePieces(stage);
  let view = 'table';
  const hud = makeHud({ title: 'Chess', steps: [], agent: opponent, sides: true, on: { view(v) { view = v; hud.view(v); stage.redraw(); }, menu() {}, play() {}, mute() {}, help() {}, proceed() {}, again() {} } });
  pieces.set(fromFen(START), false);
  hud.view(view);
  document.getElementById('loading').remove();
  hud.start({ ongoing: null, against: 'agent', level: 'normal', names: ['Player 1', 'Player 2'], side: 'random' });
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'v') { view = view === 'top' ? 'table' : 'top'; hud.view(view); } });
  stage.run((dt) => { pieces.update(dt); return { view, player: 0, look: { x: 0, z: 0 }, near: null }; });
});
