// Flat round things that slide on a board, seen from above: metres and seconds. No three.js here, so
// an opponent can try shots out and tests run without a screen. The same shot always ends the same way.
export const STEP = 0.001;
const REST = 0.004; // slower than this is standing still

// type: { r: radius, m: mass, slow: friction in m/s² }
export const disc = (type, x, z, more) => ({ ...type, x, z, vx: 0, vz: 0, on: true, ...more });
export const makeWorld = (discs) => ({ discs, events: [], time: 0 });
export const copyWorld = (w) => ({ discs: w.discs.map((d) => ({ ...d })), events: [], time: 0 });
export const still = (w) => !w.discs.some((d) => d.on && (d.vx || d.vz));
export function push(world, d, dx, dz, speed) {
  d.vx = dx * speed; d.vz = dz * speed;
  world.events = []; world.time = 0;
}

// board.bounce: how lively two discs meet; board.edges(world, d) keeps a disc on the board and may take it off.
export function step(world, board, dt = STEP) {
  const all = world.discs;
  world.time += dt;
  for (const d of all) {
    if (!d.on || !(d.vx || d.vz)) continue;
    d.x += d.vx * dt; d.z += d.vz * dt;
    const v = Math.hypot(d.vx, d.vz), left = v - d.slow * dt;
    if (left < REST) { d.vx = 0; d.vz = 0; } else { d.vx *= left / v; d.vz *= left / v; }
  }
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (!a.on) continue;
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      if (!b.on || !(a.vx || a.vz || b.vx || b.vz)) continue;
      const x = b.x - a.x, z = b.z - a.z, near = a.r + b.r, d2 = x * x + z * z;
      if (d2 >= near * near) continue;
      const d = Math.sqrt(d2) || 1e-9, nx = d2 ? x / d : 1, nz = d2 ? z / d : 0, sum = a.m + b.m, deep = near - d;
      a.x -= nx * deep * (b.m / sum); a.z -= nz * deep * (b.m / sum);
      b.x += nx * deep * (a.m / sum); b.z += nz * deep * (a.m / sum);
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      const hit = ((1 + board.bounce) * closing) / sum;
      a.vx -= nx * hit * b.m; a.vz -= nz * hit * b.m;
      b.vx += nx * hit * a.m; b.vz += nz * hit * a.m;
      world.events.push({ type: 'hit', a: a.id, b: b.id, speed: closing });
    }
  }
  for (const d of all) if (d.on) board.edges(world, d);
}
// To the end, or until done(world) says so. Nothing slides for longer than a few seconds.
export function run(world, board, done) {
  while (!still(world) && world.time < 12 && !done?.(world)) step(world, board);
  return world;
}

// A straight edge: back inside, and away from it again.
export function edge(world, d, axis, limit, bounce) {
  if (Math.abs(d[axis]) <= limit) return;
  const s = Math.sign(d[axis]), v = axis === 'x' ? 'vx' : 'vz';
  d[axis] = s * limit;
  if (d[v] * s <= 0) return;
  world.events.push({ type: 'edge', id: d.id, speed: Math.abs(d[v]) });
  d[v] *= -bounce;
}
export const isFree = (world, x, z, r, but = null) => !world.discs.some((d) => d.on && d !== but && Math.hypot(d.x - x, d.z - z) < d.r + r + 0.0003);
// The free place nearest to (x, z).
export function freeNear(world, x, z, r, but) {
  for (let ring = 0; ring < 60; ring++) {
    for (let i = 0, n = Math.max(1, ring * 6); i < n; i++) {
      const a = (i / n) * 2 * Math.PI, far = (ring * r) / 2, p = { x: x + far * Math.cos(a), z: z + far * Math.sin(a) };
      if (isFree(world, p.x, p.z, r, but)) return p;
    }
  }
  return { x, z };
}
export const gauss = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
