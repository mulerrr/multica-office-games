// The painted board and the pieces on it. The frame and the table come from the office.
import * as THREE from 'three';
import { sounds } from '../billiards/sound.js';
import { BASE, BASE_X, HALF, kindOf, PIECE, POCKET, POCKETS, STRIKER } from './board.js';

const COLOUR = { white: '#f1e5c6', black: '#28231f', queen: '#c8281d', striker: '#e8b04a' }, EDGE = { white: '#d6c69d', black: '#171310', queen: '#8f1710', striker: '#a5701f' };
const THICK = 0.009;

// wood: the realistic look's own oak under the paint
function painted(wood) {
  const size = 1536, c = document.createElement('canvas'), x = c.getContext('2d'), m = size / (2 * HALF), at = (v) => (v + HALF) * m;
  c.width = c.height = size;
  x.fillStyle = '#cf9c58'; x.fillRect(0, 0, size, size);
  if (wood) { x.drawImage(wood, 0, 0, wood.width * 0.6, wood.height * 0.6, 0, 0, size, size); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ffd9a0'; x.fillRect(0, 0, size, size); x.globalCompositeOperation = 'source-over'; }
  else for (let i = 0; i < 420; i++) { // grain
    x.strokeStyle = `rgba(${i % 3 ? '120,70,20' : '255,235,190'},${0.02 + Math.random() * 0.05})`; x.lineWidth = 1 + Math.random() * 3;
    const y = Math.random() * size, d = (Math.random() - 0.5) * 26;
    x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(size / 3, y + d, (size * 2) / 3, y - d, size, y + d / 2); x.stroke();
  }
  const ring = (px, pz, r, stroke, width, fill) => { x.beginPath(); x.arc(at(px), at(pz), r * m, 0, 7); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = width * m; x.stroke(); } };
  const ink = '#2a1a10', red = '#b8281c';
  for (let side = 0; side < 4; side++) { // the four base lines
    x.save(); x.translate(size / 2, size / 2); x.rotate((side * Math.PI) / 2); x.translate(-size / 2, -size / 2);
    for (const [off, w] of [[STRIKER.r - 0.004, 0.0035], [-(STRIKER.r - 0.004), 0.0015]]) { x.strokeStyle = ink; x.lineWidth = w * m; x.beginPath(); x.moveTo(at(-BASE_X), at(BASE + off)); x.lineTo(at(BASE_X), at(BASE + off)); x.stroke(); }
    for (const s of [-1, 1]) { ring(s * BASE_X, BASE, STRIKER.r - 0.004, ink, 0.0015, wood ? null : '#cf9c58'); ring(s * BASE_X, BASE, STRIKER.r - 0.008, null, 0, red); }
    // an arrow to each corner
    x.strokeStyle = ink; x.lineWidth = 0.0015 * m; x.beginPath(); x.moveTo(at(0.135), at(0.135)); x.lineTo(at(0.3), at(0.3)); x.stroke();
    x.beginPath(); x.arc(at(0.15), at(0.15), 0.022 * m, Math.PI * 0.55, Math.PI * 1.95); x.stroke();
    x.restore();
  }
  ring(0, 0, 0.085, ink, 0.0025); ring(0, 0, 0.079, ink, 0.001); ring(0, 0, PIECE.r, red, 0.0012, '#d4533a');
  for (let i = 0; i < 8; i++) { // a star in the middle
    const a = (i * Math.PI) / 4, p = (far, b) => [at(Math.cos(b) * far), at(Math.sin(b) * far)];
    x.fillStyle = i % 2 ? red : ink; x.beginPath(); x.moveTo(...p(0.076, a)); x.lineTo(...p(0.026, a + 0.3)); x.lineTo(...p(0.018, a)); x.lineTo(...p(0.026, a - 0.3)); x.fill();
  }
  for (const p of POCKETS) ring(p.x, p.z, POCKET, '#5b3214', 0.004, '#0d0705');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function face(kind) { // rings on top of a piece
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 128;
  x.fillStyle = COLOUR[kind]; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = kind === 'black' ? '#5a5048' : EDGE[kind];
  for (const [r, w] of [[50, 5], [34, 3], [14, 4]]) { x.lineWidth = w; x.beginPath(); x.arc(64, 64, r, 0, 7); x.stroke(); }
  if (kind === 'striker') { x.fillStyle = '#b8281c'; x.beginPath(); x.arc(64, 64, 12, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function dress(stage) {
  const { board, look } = stage;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, 2 * HALF).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: painted(look?.picture('oak')), roughness: look ? 0.32 : 0.8, envMapIntensity: look ? 0.8 : 0.6 }));
  top.position.y = 0.0018; top.receiveShadow = true;
  board.add(top);
  const shapes = new Map(), models = new Map(), falls = new Map();
  for (const [r, kinds] of [[PIECE.r, ['white', 'black', 'queen']], [STRIKER.r, ['striker']]]) {
    const b = 0.0016, edge = [[0, 0], [r - b, 0], [r, b], [r, THICK - b], [r - b, THICK]].map(([x, y]) => new THREE.Vector2(x, y));
    const side = new THREE.LatheGeometry(edge, 36), lid = new THREE.CircleGeometry(r - b, 36).rotateX(-Math.PI / 2).translate(0, THICK, 0);
    for (const kind of kinds) shapes.set(kind, [side, new THREE.MeshStandardMaterial({ color: EDGE[kind], roughness: look ? 0.3 : 0.6 }), lid, new THREE.MeshStandardMaterial({ map: face(kind), roughness: look ? 0.35 : 0.85, envMapIntensity: look ? 0.9 : 0.5 })]);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(STRIKER.r + 0.003, STRIKER.r + 0.0065, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }));
  ring.position.y = 0.003; ring.visible = false;
  board.add(ring);
  const modelOf = (id) => {
    if (!models.has(id)) {
      const [side, edge, lid, mark] = shapes.get(kindOf(id)), g = new THREE.Group();
      for (const m of [new THREE.Mesh(side, edge), new THREE.Mesh(lid, mark)]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      g.position.y = 0.0025;
      board.add(g);
      models.set(id, g);
    }
    return models.get(id);
  };
  return {
    place(world, dt, rolling) {
      let moving = false;
      for (const d of world.discs) {
        const m = modelOf(d.id), fall = falls.get(d.id);
        if (fall && !d.on) { // into the pocket
          fall.t += dt;
          const k = Math.min(1, fall.t / 0.22);
          m.position.set(fall.x + (fall.px - fall.x) * Math.min(1, k * 2), 0.0025 - 0.04 * k * k, fall.z + (fall.pz - fall.z) * Math.min(1, k * 2));
          if (k === 1) falls.delete(d.id);
          m.visible = k < 1; moving = true;
          continue;
        }
        if (!d.on) { m.visible = false; continue; }
        if (fall) falls.delete(d.id);
        const near = Math.hypot(m.position.x - d.x, m.position.z - d.z) < 0.0005;
        if (rolling || !m.visible || near || d.id === 0) m.position.set(d.x, 0.0025, d.z);
        else { const k = 1 - Math.exp(-10 * dt); m.position.x += (d.x - m.position.x) * k; m.position.z += (d.z - m.position.z) * k; m.position.y = 0.0025; moving = true; }
        m.visible = true;
      }
      const s = world.discs[0];
      ring.position.x = s.x; ring.position.z = s.z;
      return moving;
    },
    face() {},
    mark(world, match, mine, held) { ring.visible = mine && !held; },
    event(e) {
      if (e.type === 'pot') { falls.set(e.id, { t: 0, x: e.x, z: e.z, px: e.pocket.x, pz: e.pocket.z }); sounds.pot(); stage.people.react(e.id === 0 ? 'oh' : 'clap'); }
      if (e.type === 'hit') sounds.hit(e.speed * 1.2);
      if (e.type === 'edge') sounds.cushion(e.speed);
    },
  };
}
