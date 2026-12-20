// The balls on the cloth, seen from above: metres and seconds, x along the table, z across it, y up.
// No three.js here, so the opponent can try shots out and tests can run without a screen.
// The same shot always ends the same way.
export const R = 0.0286; // a ball
export const HX = 1.12, HZ = 0.56; // the cloth between the cushions' noses
export const DEPTH = 0.05; // nose to back of a cushion
export const STEP = 0.002;
export const SPOT = HX / 2; // the rack's front ball; the cue ball starts at -SPOT
export const MAX_SPEED = 7.5;

const G = 9.81, SLIDE = 0.2, ROLL = 0.013, TWIST = 38; // friction: sliding, rolling; loss of side spin (rad/s²)
const BALL_E = 0.95, CUSHION_E = 0.78, CUSHION_GRIP = 0.16;
const REST = 0.004; // slower than this is standing still

// ---- the table: cushions and pockets, also used to draw it
const CORNER = 0.088, CORNER_BACK = 0.024; // where a cushion ends, measured from the corner: nose, back
const SIDE = 0.0675, SIDE_BACK = 0.055; // the same from the middle pocket's centre
export const POCKETS = [];
for (const z of [-1, 1]) for (const x of [-1, 0, 1]) {
  POCKETS.push(x ? { x: x * (HX + 0.03), z: z * (HZ + 0.03), r: 0.06 } : { x: 0, z: z * (HZ + 0.045), r: 0.055 });
}
// Each cushion as [back, nose, nose, back]
export const CUSHIONS = [];
for (const s of [-1, 1]) {
  for (const t of [-1, 1]) {
    CUSHIONS.push([[t * (HX - CORNER_BACK), s * (HZ + DEPTH)], [t * (HX - CORNER), s * HZ], [t * SIDE, s * HZ], [t * SIDE_BACK, s * (HZ + DEPTH)]]);
  }
  CUSHIONS.push([[s * (HX + DEPTH), -HZ + CORNER_BACK], [s * HX, -HZ + CORNER], [s * HX, HZ - CORNER], [s * (HX + DEPTH), HZ - CORNER_BACK]]);
}
const WALLS = [], TIPS = [];
for (const c of CUSHIONS) {
  const mx = (c[0][0] + c[3][0]) / 2, mz = (c[0][1] + c[3][1]) / 2; // behind the cushion
  for (let i = 0; i < 3; i++) {
    const [ax, az] = c[i], [bx, bz] = c[i + 1], len = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / len, tz = (bz - az) / len;
    const side = (mx - ax) * -tz + (mz - az) * tx > 0 ? -1 : 1; // the normal points away from the cushion
    WALLS.push({ ax, az, tx, tz, len, nx: -tz * side, nz: tx * side });
  }
  TIPS.push(c[1], c[2]);
}

// ---- balls
export const makeBall = (n, x, z) => ({ n, x, z, vx: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true });
export const makeWorld = (balls) => ({ balls, events: [], time: 0 });
export const copyWorld = (w) => ({ balls: w.balls.map((b) => ({ ...b })), events: [], time: 0 });

// Fifteen balls: the 8 in the middle, a solid and a stripe in the back corners, the rest mixed.
export function rack(random = Math.random) {
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7]), stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);
  const corners = shuffle([solids.pop(), stripes.pop()]), rest = shuffle([...solids, ...stripes]);
  const balls = [makeBall(0, -SPOT, 0)], gap = 2 * R + 0.0003;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
    const n = row === 2 && i === 1 ? 8 : row === 4 && (i === 0 || i === 4) ? corners.pop() : rest.pop();
    const loose = () => (random() - 0.5) * 0.0002; // no rack is perfect, so no two breaks are alike
    balls.push(makeBall(n, SPOT + row * gap * Math.sqrt(3) / 2 + loose(), (i - row / 2) * gap + loose()));
  }
  return balls;
}

// Hit the cue ball. side and top: where the cue touches it, -1..1 (right and up are positive).
export function strike(world, { dx, dz, speed, side = 0, top = 0 }) {
  const b = world.balls.find((o) => o.n === 0), spin = (2.5 * speed * 0.5) / R;
  Object.assign(b, { vx: dx * speed, vz: dz * speed, wx: dz * spin * top, wz: -dx * spin * top, wy: spin * side });
  world.events = [];
  world.time = 0;
}

const moving = (b) => b.on && (b.vx !== 0 || b.vz !== 0);
export const still = (world) => !world.balls.some(moving);
// Room for a ball here? Used for the cue ball in hand and for putting the 8 back.
export const isFree = (world, x, z, n = 0) => Math.abs(x) <= HX - R && Math.abs(z) <= HZ - R
  && !world.balls.some((b) => b.on && b.n !== n && Math.hypot(b.x - x, b.z - z) < 2 * R + 0.0005);

export function putOnSpot(world, n) {
  let x = SPOT, dir = 1;
  while (!isFree(world, x, 0, n)) { x += dir * 0.002; if (x > HX - R) { x = SPOT; dir = -1; } }
  Object.assign(world.balls.find((b) => b.n === n), makeBall(n, x, 0));
}

// The cloth's grip: a sliding ball is pulled towards rolling; a rolling one slowly stops.
function friction(b, h) {
  const ux = b.vx + R * b.wz, uz = b.vz - R * b.wx, u = Math.hypot(ux, uz);
  if (u > 3.5 * SLIDE * G * h) {
    const dv = SLIDE * G * h, dw = (2.5 * dv) / R;
    b.vx -= (dv * ux) / u; b.vz -= (dv * uz) / u;
    b.wx += (dw * uz) / u; b.wz -= (dw * ux) / u;
  } else {
    b.vx -= (2 / 7) * ux; b.vz -= (2 / 7) * uz;
    const v = Math.hypot(b.vx, b.vz), k = v < REST ? 0 : Math.max(0, 1 - (ROLL * G * h) / v);
    b.vx *= k; b.vz *= k;
    b.wx = b.vz / R; b.wz = -b.vx / R;
    if (k === 0) { b.wy = 0; return; }
  }
  b.wy = Math.sign(b.wy) * Math.max(0, Math.abs(b.wy) - TWIST * h);
}

// When does a ball at p going v touch a cushion within `left`? Writes the cushion's normal into hit.
function cushionHit(x, z, vx, vz, left, hit) {
  if (Math.abs(x + vx * left) < HX - R && Math.abs(z + vz * left) < HZ - R) return hit;
  for (const w of WALLS) {
    const vn = vx * w.nx + vz * w.nz;
    if (vn > -1e-6) continue;
    const d = (x - w.ax) * w.nx + (z - w.az) * w.nz;
    if (d < 0) continue;
    const t = Math.max(0, (d - R) / -vn);
    if (t > left || t >= hit.t) continue;
    const along = (x + vx * t - w.ax) * w.tx + (z + vz * t - w.az) * w.tz;
    if (along >= 0 && along <= w.len) { hit.t = t; hit.nx = w.nx; hit.nz = w.nz; hit.cushion = true; }
  }
  for (const [px, pz] of TIPS) {
    const t = meet(x - px, z - pz, vx, vz, R);
    if (t > left || t >= hit.t) continue;
    hit.t = t; hit.nx = (x + vx * t - px) / R; hit.nz = (z + vz * t - pz) / R; hit.cushion = true;
  }
  return hit;
}
// When are two things, at distance (x, z) and nearing at (vx, vz), exactly `reach` apart?
function meet(x, z, vx, vz, reach) {
  const b = x * vx + z * vz, dd = x * x + z * z;
  if (b > -1e-6 * reach) return Infinity;
  const c = dd - reach * reach;
  if (c <= 0) return 0;
  const a = vx * vx + vz * vz, disc = b * b - a * c;
  return disc < 0 ? Infinity : (-b - Math.sqrt(disc)) / a;
}

function bounce(b, nx, nz) {
  const tx = nz, tz = -nx; // up × normal
  const vn = b.vx * nx + b.vz * nz, vt = b.vx * tx + b.vz * tz;
  const out = -vn * CUSHION_E, grip = CUSHION_GRIP * (out - vn);
  const j = Math.max(-grip, Math.min(grip, (-2 / 7) * (vt - R * b.wy))); // side spin turns into a push along the cushion
  b.vx = nx * out + tx * (vt + j); b.vz = nz * out + tz * (vt + j);
  b.wy -= (2.5 * j) / R;
  const wn = b.wx * nx + b.wz * nz, wt = (0.5 * out) / R; // the cushion takes most of the roll
  b.wx = wn * nx + wt * tx; b.wz = wn * nz + wt * tz;
}

function collide(a, b) {
  let nx = b.x - a.x, nz = b.z - a.z; const d = Math.hypot(nx, nz); nx /= d; nz /= d;
  const speed = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  const j = (speed * (1 + (speed < 0.01 ? 0 : BALL_E))) / 2;
  a.vx -= j * nx; a.vz -= j * nz; b.vx += j * nx; b.vz += j * nz;
  return speed;
}

export function step(world, h = STEP) {
  const { balls, events } = world;
  for (const b of balls) if (moving(b)) friction(b, h);
  let left = h;
  for (let guard = 0; guard < 400 && left > 0; guard++) {
    const hit = { t: Infinity, nx: 0, nz: 0, cushion: false };
    let a = null, b = null;
    for (let i = 0; i < balls.length; i++) {
      const p = balls[i];
      if (!p.on) continue;
      const go = moving(p);
      if (go) {
        const before = hit.t;
        cushionHit(p.x, p.z, p.vx, p.vz, left, hit);
        if (hit.t < before) { a = p; b = null; }
      }
      for (let k = i + 1; k < balls.length; k++) {
        const q = balls[k];
        if (!q.on || (!go && !moving(q))) continue;
        const t = meet(q.x - p.x, q.z - p.z, q.vx - p.vx, q.vz - p.vz, 2 * R);
        if (t <= left && t < hit.t) { hit.t = t; a = p; b = q; }
      }
    }
    const t = a ? hit.t : left;
    for (const o of balls) if (o.on) { o.x += o.vx * t; o.z += o.vz * t; }
    left -= t;
    if (!a) break;
    if (b) events.push({ type: 'hit', a: a.n, b: b.n, speed: collide(a, b), time: world.time });
    else {
      events.push({ type: 'cushion', ball: a.n, speed: -(a.vx * hit.nx + a.vz * hit.nz), time: world.time });
      bounce(a, hit.nx, hit.nz);
    }
  }
  for (const b of balls) {
    if (!moving(b)) continue;
    let pocket = POCKETS.findIndex((p) => Math.hypot(b.x - p.x, b.z - p.z) < p.r);
    if (pocket < 0 && (Math.abs(b.x) > HX + DEPTH || Math.abs(b.z) > HZ + DEPTH)) pocket = nearestPocket(b.x, b.z);
    if (pocket < 0) continue;
    events.push({ type: 'pot', ball: b.n, pocket, speed: Math.hypot(b.vx, b.vz), vx: b.vx, vz: b.vz, time: world.time });
    b.on = false; b.vx = b.vz = b.wx = b.wy = b.wz = 0;
  }
  world.time += h;
}

export function nearestPocket(x, z) {
  let best = 0;
  POCKETS.forEach((p, i) => { if (Math.hypot(x - p.x, z - p.z) < Math.hypot(x - POCKETS[best].x, z - POCKETS[best].z)) best = i; });
  return best;
}

// What the rules need to know about a finished shot.
export function shotOf(events) {
  const i = events.findIndex((e) => e.type === 'hit' && (e.a === 0 || e.b === 0));
  return {
    first: i < 0 ? null : events[i].a || events[i].b,
    rail: i >= 0 && events.slice(i).some((e) => e.type !== 'hit'),
    pots: events.filter((e) => e.type === 'pot').map(({ ball, pocket }) => ({ ball, pocket })),
  };
}

// Where the cue ball goes until it touches something or drops, for the aiming lines:
// { x, z, ball, cut, aim: where the ball it hits goes, off: where the cue ball goes }
export function trace(world, dx, dz) {
  const c = world.balls.find((b) => b.n === 0), hit = cushionHit(c.x, c.z, dx, dz, 5, { t: 5, nx: 0, nz: 0, cushion: false });
  let ball = null, t = hit.t;
  for (const b of world.balls) {
    if (!b.on || b.n === 0) continue;
    const at = meet(b.x - c.x, b.z - c.z, -dx, -dz, 2 * R);
    if (at < t) { t = at; ball = b; }
  }
  for (const p of POCKETS) {
    const at = meet(p.x - c.x, p.z - c.z, -dx, -dz, p.r);
    if (at < t) { t = at; ball = null; }
  }
  const x = c.x + dx * t, z = c.z + dz * t;
  if (!ball) return { x, z, ball: null };
  const nx = (ball.x - x) / (2 * R), nz = (ball.z - z) / (2 * R), cut = dx * nx + dz * nz;
  return { x, z, ball: ball.n, cut, aim: [nx, nz], off: [dx - cut * nx, dz - cut * nz] };
}
