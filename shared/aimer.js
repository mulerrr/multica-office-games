// Aiming by pulling back: the line ahead, where it first touches, and the pull behind.
import * as THREE from 'three';

// The first thing a disc meets on its way along (dx, dz): { far, d: the disc or null, nx, nz }.
// walls: [half x, half z]
export function firstTouch(world, me, dx, dz, walls) {
  let far = Math.min(...[[dx, me.x, walls[0]], [dz, me.z, walls[1]]].map(([v, at, half]) => (v ? (half - me.r - at * Math.sign(v)) / Math.abs(v) : Infinity)));
  let best = { far: Math.max(0, far), d: null, nx: 0, nz: 0 };
  for (const d of world.discs) {
    if (!d.on || d === me) continue;
    const x = d.x - me.x, z = d.z - me.z, along = x * dx + z * dz, off = Math.abs(x * dz - z * dx), near = d.r + me.r;
    if (along <= 0 || off >= near) continue;
    far = along - Math.sqrt(near * near - off * off);
    if (far < best.far) best = { far: Math.max(0, far), d, nx: (x - dx * far) / near, nz: (z - dz * far) / near };
  }
  return best;
}

export function makeAimer(board, width) {
  const paint = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const bar = new THREE.BoxGeometry(1, 0.0006, width).translate(0.5, 0, 0), white = paint('#fff8e2', 0.9), pull = paint('#8fcf4f', 0.95);
  const add = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.visible = false; m.renderOrder = 2; board.add(m); return m; };
  const line = add(bar, white), next = add(bar, white), back = add(bar, pull), ghost = add(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), white), tip = add(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), pull);
  const lay = (m, x, z, dx, dz, long) => { m.visible = long > 0.001; m.position.set(x, 0.004, z); m.rotation.y = Math.atan2(-dz, dx); m.scale.set(long, 1, 1); };
  const low = new THREE.Color('#8fcf4f'), mid = new THREE.Color('#f2c94c'), high = new THREE.Color('#ef5a3c');
  const hide = () => { for (const m of [line, next, back, ghost, tip]) m.visible = false; };
  return {
    hide,
    // me pushed along (dx, dz); power 0..1; reach: how long the line after the touch is; full: how far a full pull is
    show(world, me, dx, dz, power, { walls, reach, full }) {
      const t = firstTouch(world, me, dx, dz, walls), x = me.x + dx * t.far, z = me.z + dz * t.far;
      lay(line, me.x + dx * me.r, me.z + dz * me.r, dx, dz, Math.max(0, t.far - 2 * me.r));
      ghost.visible = t.far > 0.002; ghost.position.set(x, 0.004, z); ghost.scale.setScalar(me.r);
      lay(next, t.d ? t.d.x + t.nx * t.d.r : 0, t.d ? t.d.z + t.nz * t.d.r : 0, t.nx, t.nz, t.d ? reach : 0);
      pull.color.lerpColors(power < 0.5 ? low : mid, power < 0.5 ? mid : high, (power * 2) % 1 || (power ? 1 : 0));
      const long = power * full;
      lay(back, me.x - dx * me.r, me.z - dz * me.r, -dx, -dz, Math.max(0, long - me.r));
      tip.visible = long > me.r; tip.position.set(me.x - dx * long, 0.0045, me.z - dz * long); tip.scale.setScalar(width * 2.2);
    },
  };
}
