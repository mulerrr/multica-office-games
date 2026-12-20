// The balls as you see them: paint, numbers, rolling and dropping into a pocket.
import * as THREE from 'three';
import { POCKETS, R } from './physics.js';

// solids 1-7 and the 8; a stripe has the colour of the solid eight below it
export const PAINT = [null, '#f0b429', '#2460c8', '#d8322a', '#6a37a8', '#ee7623', '#1f8a48', '#8c2f20', '#17130f'];
export const colorOf = (n) => PAINT[n > 8 ? n - 8 : n];
const IVORY = '#f7ecd2', INK = '#17130f';

function skin(n) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = n === 0 || n > 8 ? IVORY : PAINT[n];
  x.fillRect(0, 0, 1024, 512);
  if (n > 8) { x.fillStyle = colorOf(n); x.fillRect(0, 142, 1024, 228); }
  for (const cx of [256, 768]) {
    if (n === 0) { x.fillStyle = '#c8372b'; x.beginPath(); x.arc(cx, 256, 13, 0, 7); x.fill(); continue; } // shows its spin
    x.fillStyle = IVORY; x.beginPath(); x.arc(cx, 256, 83, 0, 7); x.fill();
    x.fillStyle = INK; x.font = `${n > 9 ? 100 : 118}px "Lilita One"`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(n, cx, 262);
    if (n === 6 || n === 9) x.fillRect(cx - 23, 311, 46, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const axis = new THREE.Vector3(), turn = new THREE.Quaternion();

export function makeBalls(scene) {
  const shape = new THREE.SphereGeometry(R, 48, 32);
  const balls = Array.from({ length: 16 }, (_, n) => {
    const m = new THREE.Mesh(shape, new THREE.MeshPhysicalMaterial({ map: skin(n), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5 }));
    m.castShadow = m.receiveShadow = true;
    m.visible = false;
    scene.add(m);
    return m;
  });
  const falling = new Map(); // n -> how it drops

  return {
    meshes: balls,
    // Put every ball where the physics has it, number up and tidy.
    reset(world) {
      falling.clear();
      for (const m of balls) m.visible = false;
      for (const b of world.balls) if (b.on) balls[b.n].rotation.set(-0.95 + Math.sin(b.n * 7) * 0.35, Math.sin(b.n * 3) * 0.6, 0);
      this.place(world);
    },
    place(world) {
      for (const b of world.balls) {
        if (b.on) { falling.delete(b.n); balls[b.n].visible = true; balls[b.n].position.set(b.x, R, b.z); }
      }
    },
    // After each step of the physics
    roll(world, h) {
      for (const b of world.balls) {
        if (!b.on) continue;
        const w = Math.hypot(b.wx, b.wy, b.wz);
        if (w > 0) balls[b.n].quaternion.premultiply(turn.setFromAxisAngle(axis.set(b.wx / w, b.wy / w, b.wz / w), w * h));
      }
    },
    drop({ ball, pocket, vx, vz }) {
      const slow = Math.min(1, 1.1 / (Math.hypot(vx, vz) || 1));
      falling.set(ball, { p: POCKETS[pocket], vx: vx * slow, vz: vz * slow, vy: 0 });
    },
    // Dropping balls; true while any still moves.
    fall(dt) {
      for (const [n, f] of falling) {
        const { position: at, rotation } = balls[n];
        f.vy -= 9.81 * dt;
        at.x += f.vx * dt; at.z += f.vz * dt; at.y += f.vy * dt;
        const dx = at.x - f.p.x, dz = at.z - f.p.z, d = Math.hypot(dx, dz), room = f.p.r - R;
        if (d > room && Math.hypot(at.x + f.vx * dt - f.p.x, at.z + f.vz * dt - f.p.z) > d) { // off the pocket's wall
          const out = (f.vx * dx + f.vz * dz) / d;
          f.vx -= (1.4 * out * dx) / d; f.vz -= (1.4 * out * dz) / d;
        }
        if (d > room && at.y < 0) { at.x = f.p.x + (dx / d) * room; at.z = f.p.z + (dz / d) * room; }
        rotation.x += 9 * dt;
        if (at.y < -0.16) { balls[n].visible = false; falling.delete(n); }
      }
      return falling.size > 0;
    },
  };
}
