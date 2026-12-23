// The cue, the aiming lines, and the rings that mark a pocket or the cue ball in hand.
import * as THREE from 'three';
import { DEPTH, HX, HZ, POCKETS, R, trace } from './physics.js';
import { turnedMetres } from '../shared/look.js';
import { COLORS, mesh, RAIL } from './table.js';

const LENGTH = 1.45, UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
export const FLAT = 0.07; // how steep the cue always is

export function makeCue(scene, look = null) {
  const cue = new THREE.Group(); // lies along -y from its tip
  const std = (color, roughness, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const brass = look ? look.material('brassy') : std(COLORS.brass, 0.28, { metalness: 0.85 });
  const wood = (name, tint, color) => (look ? look.material(name, tint, { roughness: 0.32 }) : std(color, 0.35));
  let at = 0;
  for (const [r0, r1, long, material] of [
    [0.0058, 0.006, 0.01, std('#3f78b5', 0.9)], [0.006, 0.0062, 0.022, std('#fbf6e6', 0.35)], [0.0062, 0.0105, 0.72, wood('oak', '#ffe9c4', '#d9a767')],
    [0.0107, 0.0109, 0.012, brass], [0.0109, 0.0135, 0.3, look ? look.material('hide', '#b0564a') : std('#8e2a1c', 0.4)], [0.0136, 0.0137, 0.012, brass], [0.0137, 0.015, 0.374, wood('walnut', '#8a7468', '#3a1c0e')],
  ]) {
    mesh(turnedMetres(new THREE.CylinderGeometry(r0, r1, long, 28), 0.09, long), material, cue, [0, -at - long / 2, 0]);
    at += long;
  }
  scene.add(cue);
  return cue;
}

// How steep the cue must be to clear the frame and the balls behind the cue ball.
export function liftOf(world, c, dx, dz) {
  let lift = FLAT;
  const clear = (distance, height) => { if (distance < LENGTH) lift = Math.max(lift, Math.atan2(height - R, Math.max(distance, 0.05))); };
  const toX = dx > 0 ? (c.x + HX + DEPTH) / dx : dx < 0 ? (c.x - HX - DEPTH) / dx : Infinity;
  const toZ = dz > 0 ? (c.z + HZ + DEPTH) / dz : dz < 0 ? (c.z - HZ - DEPTH) / dz : Infinity;
  clear(Math.min(toX, toZ), RAIL + 0.02);
  for (const b of world.balls) {
    if (!b.on || b.n === 0) continue;
    const x = b.x - c.x, z = b.z - c.z, behind = -(x * dx + z * dz), aside = Math.abs(x * dz - z * dx);
    if (behind > 0 && aside < R + 0.014) clear(behind, 2 * R + 0.016);
  }
  return Math.min(lift, 0.6);
}

export function makeAim(scene, look) {
  const cue = makeCue(scene, look);
  const paint = (opacity) => new THREE.MeshBasicMaterial({ color: COLORS.cream, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const flat = (geometry, material, y) => mesh(geometry.rotateX(-Math.PI / 2), material, scene, [0, y, 0], false);
  const lines = [0.75, 0.75, 0.45].map((opacity) => flat(new THREE.PlaneGeometry(1, 1), paint(opacity), 0.002));
  const ghost = flat(new THREE.CircleGeometry(R, 40), paint(0.42), 0.0018);
  const hand = flat(new THREE.TorusGeometry(R + 0.012, 0.0035, 8, 48), paint(0.9), 0.004);
  const gold = new THREE.MeshBasicMaterial({ color: COLORS.glow, toneMapped: false });
  const rings = POCKETS.map((p) => {
    const ring = flat(new THREE.TorusGeometry(p.r + 0.018, 0.007, 10, 48), gold, RAIL + 0.012);
    ring.position.x = p.x;
    ring.position.z = p.z;
    return ring;
  });
  for (const o of [cue, ...lines, ghost, hand, ...rings]) o.visible = false;

  // a line from `from` to `to` metres along (dx, dz)
  const draw = (line, x, z, dx, dz, from, to, width) => {
    line.visible = to > from;
    if (!line.visible) return;
    line.position.x = x + (dx * (from + to)) / 2;
    line.position.z = z + (dz * (from + to)) / 2;
    line.rotation.y = -Math.atan2(dz, dx);
    line.scale.set(to - from, 1, width);
  };

  return {
    cue,
    hide() { for (const o of [cue, ghost, ...lines]) o.visible = false; },
    // back: from the tip to the ball; reach: how long the lines after the touch may be, null for no lines
    show(world, c, dx, dz, { back, side, top, reach, width }) {
      const lift = liftOf(world, c, dx, dz);
      dir.set(dx * Math.cos(lift), -Math.sin(lift), dz * Math.cos(lift));
      cue.visible = true;
      cue.quaternion.setFromUnitVectors(UP, dir);
      cue.position.set(c.x - dz * side * R * 0.5, R + top * R * 0.5, c.z + dx * side * R * 0.5).addScaledVector(dir, -R - back);

      for (const o of [ghost, ...lines]) o.visible = false;
      if (reach === null) return;
      const t = trace(world, dx, dz);
      draw(lines[0], c.x, c.z, dx, dz, R * 1.3, Math.hypot(t.x - c.x, t.z - c.z) - R, width);
      ghost.visible = true;
      ghost.position.x = t.x;
      ghost.position.z = t.z;
      if (t.ball === null) return;
      draw(lines[1], t.x + t.aim[0] * 2 * R, t.z + t.aim[1] * 2 * R, ...t.aim, R * 1.2, R * 1.2 + reach * t.cut, width);
      const off = Math.hypot(...t.off);
      if (off > 0.02) draw(lines[2], t.x, t.z, t.off[0] / off, t.off[1] / off, R, R + reach * 0.6 * off, width);
    },
    pockets(which) { rings.forEach((r, i) => { r.visible = which === 'all' || which === i; }); }, // 'all', one, or null
    hand(at, ok) {
      hand.visible = !!at;
      if (!at) return;
      hand.position.x = at.x;
      hand.position.z = at.z;
      hand.material.color.set(ok ? COLORS.cream : '#ff5a3c');
    },
  };
}
