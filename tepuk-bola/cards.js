// The paper players and the ball. The folded shirts are the ones on the office's table.
import * as THREE from 'three';
import { sounds } from '../billiards/sound.js';
import { BALL, CARD, FIVE, sideOf } from './pitch.js';

export const SHIRTS = ['#a62b20', '#2d4e7a'];
const NUMBERS = [1, 4, 5, 9, 10];
const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function number(n) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = 128;
  x.font = '92px "Lilita One"'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 16; x.lineJoin = 'round'; x.strokeStyle = '#1c1008'; x.fillStyle = '#fffaf0';
  x.strokeText(n, 64, 70); x.fillText(n, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, color: '#d8d0c0' });
}
function leather() {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = 256; c.height = 128;
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#26211d';
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(32 + i * 64 + (row % 2) * 32, 24 + row * 40, row === 1 ? 11 : 15, 11, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function dress(stage) {
  const { board, spare } = stage, shirts = spare.filter((o) => o.name.startsWith('loose_player'));
  const decals = NUMBERS.map(number), patch = new THREE.PlaneGeometry(0.036, 0.036);
  const cards = new Map(), yaws = new Map(), was = new Map();
  for (let id = 1; id <= 2 * FIVE; id++) {
    const side = sideOf(id), g = new THREE.Group(), shirt = shirts[side * FIVE].clone(true);
    shirt.position.set(0, 0, 0); shirt.rotation.set(0, 0, 0);
    shirt.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    shirt.children.forEach((leaf) => { // a number on both outsides
      const s = Math.sign(leaf.position.x), n = new THREE.Mesh(patch, decals[(id - 1) % FIVE]);
      n.position.set(s * 0.0032, 0.035, 0); n.rotation.y = (s * Math.PI) / 2;
      leaf.add(n);
    });
    const foot = new THREE.Mesh(new THREE.CircleGeometry(CARD.r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SHIRTS[side], transparent: true, opacity: 0.45, depthWrite: false }));
    foot.position.y = 0.0012;
    g.add(shirt, foot); g.userData.shirt = shirt;
    board.add(g); cards.set(id, g); yaws.set(id, side ? Math.PI : 0);
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 28, 18), new THREE.MeshStandardMaterial({ map: leather(), roughness: 0.5 }));
  ball.castShadow = true;
  board.add(ball);
  const rings = Array.from({ length: FIVE }, () => {
    const r = new THREE.Mesh(new THREE.RingGeometry(CARD.r + 0.003, CARD.r + 0.0075, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }));
    r.position.y = 0.0016; r.visible = false; board.add(r);
    return r;
  });
  let owner = 0, ringed = null, time = 0;
  const axis = new THREE.Vector3(), spin = new THREE.Quaternion();

  return {
    place(world, dt, rolling) {
      let moving = false;
      time += dt;
      for (const d of world.discs) {
        const m = d.id ? cards.get(d.id) : ball, old = was.get(d.id) ?? { x: d.x, z: d.z };
        const glides = !rolling && Math.hypot(old.x - d.x, old.z - d.z) > 0.0005, k = glides ? 1 - Math.exp(-7 * dt) : 1;
        const x = old.x + (d.x - old.x) * k, z = old.z + (d.z - old.z) * k, v = Math.hypot(d.vx, d.vz);
        if (glides) moving = true;
        if (d.id) {
          m.position.set(x, 0, z);
          const shirt = m.userData.shirt, hop = Math.min(1, v / 0.8), to = turned(yaws.get(d.id) - shirt.rotation.y); // paper hops when it is tapped
          shirt.position.y = 0.007 * hop * Math.abs(Math.sin(time * 34 + d.id));
          shirt.rotation.z = -0.16 * hop * Math.sin(time * 34 + d.id);
          if (Math.abs(to) > 0.004) { shirt.rotation.y += to * (1 - Math.exp(-16 * dt)); moving = true; }
        } else {
          const far = Math.hypot(x - old.x, z - old.z);
          m.position.set(x, BALL.r, z);
          if (far > 1e-6) m.quaternion.premultiply(spin.setFromAxisAngle(axis.set(z - old.z, 0, old.x - x).normalize(), far / BALL.r));
        }
        was.set(d.id, { x, z });
      }
      rings.forEach((r, i) => { const c = cards.get(owner * FIVE + i + 1); r.position.x = c.position.x; r.position.z = c.position.z; r.visible = ringed === 'all' || ringed === owner * FIVE + i + 1; });
      return moving;
    },
    face(id, dx, dz) { yaws.set(id, Math.atan2(-dz, dx)); },
    mark(world, match, mine, held) {
      owner = match.turn;
      ringed = held ? held.id : mine && match.winner === null ? 'all' : null;
      if (match.last?.goal !== null || !match.last) for (const id of cards.keys()) yaws.set(id, sideOf(id) ? Math.PI : 0);
    },
    event(e) {
      if (e.type === 'hit') (e.a === 0 || e.b === 0 ? sounds.hit : sounds.cushion)(e.speed * 1.6);
      if (e.type === 'edge' || e.type === 'post') sounds.cushion(e.speed);
      if (e.type === 'goal') { sounds.pot(); stage.people.react('cheer'); sounds.clap(stage.people.watching(), 2); }
    },
  };
}
