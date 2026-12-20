// The paper players and the ball. The folded shirts are the ones on the office's table.
import * as THREE from 'three';
import { sounds } from '../billiards/sound.js';
import { BALL, CARD, FIVE, keeperOf, sideOf } from './pitch.js';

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
    g.userData.seen = 1; g.userData.paints = []; // its own paint, so it alone can be seen through
    shirt.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); g.userData.paints.push({ paint: o.material, clear: o.material.transparent }); } });
    board.add(g); cards.set(id, g); yaws.set(id, side ? Math.PI : 0);
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 28, 18), new THREE.MeshStandardMaterial({ map: leather(), roughness: 0.5 }));
  ball.castShadow = true;
  board.add(ball);
  // a spot right under the ball, so one sees how high it is
  const under = new THREE.Mesh(new THREE.CircleGeometry(BALL.r, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#12200c', transparent: true, opacity: 0.45, depthWrite: false }));
  under.position.y = 0.0014; board.add(under);
  const ring = (() => {
    const r = new THREE.Mesh(new THREE.RingGeometry(CARD.r + 0.003, CARD.r + 0.0075, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }));
    r.position.y = 0.0016; r.visible = false; board.add(r);
    return r;
  })();
  let ringed = null, kickerSeen = 1, kicked = null, since = 9;
  const shaken = new Map(); // card: how hard it was hit, dying out
  const axis = new THREE.Vector3(), spin = new THREE.Quaternion();

  return {
    place(world, dt, rolling) {
      let moving = false;
      since += dt;
      for (const d of world.discs) {
        const m = d.id ? cards.get(d.id) : ball, old = was.get(d.id) ?? { x: d.x, z: d.z };
        // cards walk to their place; the ball and the keepers go exactly as they are played
        const exact = rolling && (d.id === 0 || d.id === keeperOf(0) || d.id === keeperOf(1));
        const glides = !exact && Math.hypot(old.x - d.x, old.z - d.z) > 0.0005, k = glides ? 1 - Math.exp((d.id === ringed ? -16 : -7) * dt) : 1;
        const x = old.x + (d.x - old.x) * k, z = old.z + (d.z - old.z) * k;
        if (glides) moving = true;
        if (d.id) {
          m.position.set(x, 0, z);
          const shirt = m.userData.shirt, to = turned(yaws.get(d.id) - shirt.rotation.y);
          // one sees the ball through one's own kicker
          const want = d.id === ringed ? kickerSeen : 1;
          if (m.userData.seen !== want) {
            const seen = m.userData.seen + (want - m.userData.seen) * (1 - Math.exp(-14 * dt));
            m.userData.seen = Math.abs(seen - want) < 0.01 ? want : seen;
            for (const { paint, clear } of m.userData.paints) {
              paint.opacity = m.userData.seen;
              const through = clear || m.userData.seen < 1;
              if (paint.transparent !== through) { paint.transparent = through; paint.needsUpdate = true; }
            }
            moving = true;
          }
          // the kicker throws itself at the ball; a card that is hit trembles
          const jump = d.id === kicked && since < 0.35 ? Math.sin((since / 0.35) * Math.PI) : 0, shake = (shaken.get(d.id) ?? 0) * Math.exp(-6 * dt);
          shaken.set(d.id, shake < 0.01 ? 0 : shake);
          if (jump || shake >= 0.01) moving = true;
          shirt.position.set(Math.cos(shirt.rotation.y) * 0.016 * jump, 0.01 * jump, -Math.sin(shirt.rotation.y) * 0.016 * jump);
          shirt.children.forEach((leaf) => { leaf.userData.lean ??= leaf.rotation.z; leaf.rotation.z = leaf.userData.lean * (1 - 0.55 * jump); });
          shirt.rotation.z = -0.3 * jump + 0.25 * shake * Math.sin(since * 40);
          if (Math.abs(to) > 0.004) { shirt.rotation.y += to * (1 - Math.exp(-16 * dt)); moving = true; }
        } else {
          const far = Math.hypot(x - old.x, z - old.z);
          m.position.set(x, BALL.r + d.y, z);
          under.position.x = x; under.position.z = z; under.scale.setScalar(1 + d.y * 4);
          if (far > 1e-6) m.quaternion.premultiply(spin.setFromAxisAngle(axis.set(z - old.z, 0, old.x - x).normalize(), far / BALL.r));
        }
        was.set(d.id, { x, z });
      }
      ring.visible = ringed !== null;
      if (ringed !== null) { const { x, z } = cards.get(ringed).position; ring.position.x = x; ring.position.z = z; }
      return moving;
    },
    // whoever is asked, it is the kicker that turns
    face(id, dx, dz) { if (ringed !== null) yaws.set(ringed, Math.atan2(-dz, dx)); },
    mark(world, match, mine, held) {
      kickerSeen = held ? 0.35 : mine ? 0.6 : 1;
      if (world.by) { ringed = null; return; } // the ball is on its way
      ringed = match.winner === null ? match.kicker : null;
      if (mine || world.time === 0) for (const id of cards.keys()) if (id !== ringed) yaws.set(id, sideOf(id) ? Math.PI : 0);
      if (ringed !== null) { const c = world.discs[ringed], [b] = world.discs; yaws.set(ringed, Math.atan2(c.z - b.z, b.x - c.x)); }
    },
    event(e) {
      if (e.type === 'kick') { kicked = e.id; since = 0; sounds.hit(e.speed * 1.6); }
      if (e.type === 'card') { shaken.set(e.id, Math.min(1, e.speed * 1.6)); sounds.hit(e.speed); }
      if (e.type === 'edge') sounds.cushion(e.speed);
      if (e.type === 'post') { sounds.hit(e.speed * 2); if (e.speed > 0.2) stage.people.react('oh'); }
      if (e.type === 'land' && e.speed > 0.15) sounds.cushion(e.speed * 0.5);
      if (e.type === 'goal') { sounds.pot(); stage.people.react('cheer'); sounds.clap(stage.people.watching(), 2); }
    },
  };
}
