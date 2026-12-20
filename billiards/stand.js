// Where people stand around the table, and the way from one place to another. No three.js here.
import { HX, HZ } from './physics.js';

const OUT_X = HX + 0.19, OUT_Z = HZ + 0.19; // the table's frame
const NEAR = 0.12; // from the frame, to take a shot
const WALK = 0.32; // and to walk around it
const between = (v, m) => Math.max(-m, Math.min(m, v));
export const isClear = (x, z, room = NEAR) => Math.abs(x) >= OUT_X + room - 1e-9 || Math.abs(z) >= OUT_Z + room - 1e-9;

// Where a right-handed player stands for a shot from c along (dx, dz), and where they hold the cue:
// { x, z, yaw, grip: metres from the tip, reach: how far away that is }. Facing yaw is (sin, cos).
export function standFor(c, dx, dz) {
  const X = OUT_X + NEAR, Z = OUT_Z + NEAR;
  let best = null;
  for (let grip = 0.5; grip <= 1.3; grip += 0.05) {
    const gx = c.x - dx * grip, gz = c.z - dz * grip;
    const bx = gx + dz * 0.17, bz = gz - dx * 0.17; // the cue passes on the right of the body
    const places = isClear(bx, bz) ? [[bx, bz]] : [[X, bz], [-X, bz], [bx, Z], [bx, -Z]];
    for (const [x, z] of places) {
      const reach = Math.hypot(gx - x, gz - z), ahead = (x - c.x) * dx + (z - c.z) * dz;
      const bad = reach + 0.2 * Math.abs(grip - 1) + Math.max(0, ahead + 0.3) * 3; // not in front of the ball
      if (!best || bad < best.bad) best = { x, z, grip, reach, bad };
    }
  }
  const { bad, ...at } = best;
  return { ...at, yaw: Math.atan2(c.x - dx * 0.2 - at.x, c.z - dz * 0.2 - at.z) };
}

// The corners to pass when walking around the table, the shorter way, and then the goal.
export function wayTo(from, to) {
  const X = OUT_X + WALK, Z = OUT_Z + WALK, around = 4 * (X + Z);
  // how far along the walk around the table, from the corner (X, -Z), the nearest point is
  const along = ({ x, z }) => {
    if (Math.abs(x) / X > Math.abs(z) / Z) return x > 0 ? between(z, Z) + Z : 2 * Z + 2 * X + Z - between(z, Z);
    return z > 0 ? 2 * Z + X - between(x, X) : 4 * Z + 2 * X + X + between(x, X);
  };
  const corners = [[0, X, -Z], [2 * Z, X, Z], [2 * Z + 2 * X, -X, Z], [4 * Z + 2 * X, -X, -Z]];
  const a = along(from), b = along(to), ahead = (b - a + around) % around, forwards = ahead <= around / 2;
  const far = forwards ? ahead : around - ahead;
  return corners
    .map(([at, x, z]) => ({ x, z, far: ((forwards ? at - a : a - at) + around) % around }))
    .filter((p) => p.far > 0 && p.far < far)
    .sort((p, q) => p.far - q.far)
    .map(({ x, z }) => ({ x, z }))
    .concat({ x: to.x, z: to.z });
}

const REST = [-1, 1].flatMap((s) => [{ x: 1.95 * s, z: 0.3 }, { x: 0.75 * s, z: 1.45 }, { x: 0.75 * s, z: -1.45 }]);
// Where the opponent waits: not far to walk, not beside whoever plays from c, and past the middle of
// the table from there, where you see them.
export function restFor(from, c) {
  const middle = Math.hypot(c.x, c.z) + 0.1;
  const good = (p) => {
    const x = p.x - c.x, z = p.z - c.z, far = Math.hypot(x, z);
    return Math.min(1.7, far) + (2.6 * (x * -c.x + z * -c.z)) / far / middle - 0.25 * Math.hypot(p.x - from.x, p.z - from.z);
  };
  const p = REST.reduce((a, b) => (good(b) > good(a) ? b : a));
  return { ...p, yaw: Math.atan2(-p.x * 0.6, -p.z) };
}
