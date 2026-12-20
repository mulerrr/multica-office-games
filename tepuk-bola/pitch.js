// The paper-football pitch, in metres and seconds. Sizes match tap_football_table in the office repo's
// blender/office_template.py. Side 0 has the goal at -x and plays towards +x. No three.js here, so an
// opponent can try kicks out and tests run without a screen. The same kick always ends the same way.
export const HX = 0.5, HZ = 0.32; // half the pitch
export const GOAL = 0.1, DEEP = 0.06, BAR = 0.095; // half a goal's width; its depth; under the bar
export const CARD = { r: 0.03, high: 0.06 }; // a ball higher than this flies over a card
export const BALL = { r: 0.014 };
export const FIVE = 5, STEP = 1 / 240;

const FAST = 1, GRAVITY = 2, ROLL = 0.3, AIR = 0.03, REST = 0.012;
// up: the angle it leaves the grass at; bend: how far it turns on its way, radians a metre
export const KINDS = {
  ground: { up: 0, speed: 1, bend: 0 },
  chip: { up: 0.75, speed: 1, bend: 0 },
  lob: { up: 1.08, speed: 1, bend: 0 },
  curve: { up: 0.42, speed: 1, bend: 1.2 },
};
const KEEPER = { wait: 0.2, speed: 0.17, line: 0.455 };
const BEHIND = 0.056; // from the ball to the card that kicks it
const CLEAR = 0.085; // everyone else keeps this far from the ball at the start of a kick
const INSIDE = 0.07; // a ball that stops nearer to an edge is put this far from it, so a card fits behind

// 1-2-1 and a keeper, spread over the pitch; for side 0. Side 1 stands the same, turned around.
const HOMES = [[-KEEPER.line, 0], [-0.29, -0.04], [-0.07, -0.19], [-0.07, 0.19], [0.21, 0.06]];
const POSTS = [-1, 1].flatMap((s) => [-1, 1].map((t) => ({ x: s * HX, z: t * GOAL })));

// the ball is 0, side 0 has 1-5, side 1 has 6-10; the first of a side is the keeper, the last its striker
export const sideOf = (id) => (id === 0 ? null : id <= FIVE ? 0 : 1);
export const keeperOf = (side) => 1 + side * FIVE;
export const strikerOf = (side) => FIVE + side * FIVE;
export const isKeeper = (id) => id === 1 || id === 1 + FIVE;
export const ahead = (side) => (side ? -1 : 1);
export const homeOf = (id) => { const s = ahead(sideOf(id)), [x, z] = HOMES[(id - 1) % FIVE]; return { x: x * s, z: z * s }; };
const clamp = (v, most) => Math.max(-most, Math.min(most, v));

export function newWorld() {
  const discs = [{ id: 0, r: BALL.r, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, on: true }];
  for (let id = 1; id <= 2 * FIVE; id++) discs.push({ id, r: CARD.r, ...homeOf(id), vx: 0, vz: 0, on: true });
  return { discs, events: [], time: 0, by: null, bend: 0 };
}
export const copyWorld = (w) => ({ ...w, discs: w.discs.map((d) => ({ ...d })), events: [] });
export const ballOf = (world) => world.discs[0];
export const still = ({ discs: [b] }) => !(b.vx || b.vz || b.vy || b.y);
export const scored = (world) => world.events.find((e) => e.type === 'goal')?.side ?? null; // who gets the goal

// Where a card waits: in its place, or where it stayed while its side attacks (held: { id: [x, z] }).
// A keeper stands between the ball and the middle of the goal.
export function spotOf(id, ball, held = {}) {
  if (held[id]) return { x: held[id][0], z: held[id][1] };
  const home = homeOf(id);
  return isKeeper(id) ? { x: home.x, z: clamp(ball.z * 0.35, 0.05) } : home;
}
export function nearest(ball, held, side = null) {
  let best = null, least = Infinity;
  for (let id = 1; id <= 2 * FIVE; id++) {
    if (side !== null && sideOf(id) !== side) continue;
    const p = spotOf(id, ball, held), far = Math.hypot(p.x - ball.x, p.z - ball.z);
    if (far < least) { best = id; least = far; }
  }
  return best;
}
// The kicker stands behind the ball, looking where it is going to go.
export function stand(world, id, angle) {
  const [ball] = world.discs, d = world.discs[id];
  d.x = ball.x - Math.cos(angle) * BEHIND; d.z = ball.z - Math.sin(angle) * BEHIND;
}
export const toGoal = (world, side) => Math.atan2(-ballOf(world).z, ahead(side) * HX - ballOf(world).x);

// Everyone to their place for the next kick. Doing it twice changes nothing.
export function getReady(world, { kicker, turn, held }) {
  const { discs } = world, [ball] = discs;
  ball.x = clamp(ball.x, HX - INSIDE); ball.z = clamp(ball.z, HZ - INSIDE);
  Object.assign(ball, { y: 0, vx: 0, vz: 0, vy: 0 });
  Object.assign(world, { events: [], time: 0, by: null, bend: 0 });
  const others = discs.filter((d) => d.id && d.id !== kicker);
  for (const d of others) Object.assign(d, spotOf(d.id, ball, held));
  const apart = (a, b, near, moveA) => {
    const x = b.x - a.x, z = b.z - a.z, far = Math.hypot(x, z);
    if (far >= near - 1e-9) return;
    const nx = far ? x / far : 0, nz = far ? z / far : 1, by = (near - far) / (moveA ? 2 : 1);
    if (moveA) { a.x -= nx * by; a.z -= nz * by; }
    b.x += nx * by; b.z += nz * by;
  };
  stand(world, kicker, toGoal(world, turn));
  for (let n = 0; n < 24; n++) {
    for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) {
      const [a, b] = [others[i], others[j]];
      if (isKeeper(b.id)) apart(b, a, 2 * CARD.r, false); else apart(a, b, 2 * CARD.r, !isKeeper(a.id));
    }
    for (const d of others) { apart(discs[kicker], d, 2 * CARD.r, false); apart(ball, d, CLEAR, false); d.x = clamp(d.x, HX - CARD.r); d.z = clamp(d.z, HZ - CARD.r); }
  }
  return world;
}

// shot: { id, angle, power 0..1, kind }
export function kick(world, { id, angle, power, kind }) {
  const [ball] = world.discs, { up, speed, bend } = KINDS[kind], s = ahead(sideOf(id));
  stand(world, id, angle);
  const v = FAST * speed * (0.12 + 0.88 * power), flat = v * Math.cos(up), dx = Math.cos(angle), dz = Math.sin(angle);
  Object.assign(ball, { vx: dx * flat, vz: dz * flat, vy: v * Math.sin(up) });
  // a curve always bends towards the middle of the goal it is for
  const turn = dx * -ball.z - dz * (s * HX - ball.x);
  Object.assign(world, { events: [{ type: 'kick', id, speed: v }], time: 0, by: id, bend: bend * (turn < 0 ? -1 : 1) });
}

function bounce(world, ball, axis, limit, keeps) {
  const s = Math.sign(ball[axis]), v = axis === 'x' ? 'vx' : 'vz';
  ball[axis] = s * limit;
  if (ball[v] * s <= 0) return;
  world.events.push({ type: 'edge', speed: Math.abs(ball[v]) });
  ball[v] *= -(ball.y > 0.03 ? keeps / 2 : keeps); // over the edge it loses more, and drops near it
  world.bend = 0;
}
function edges(world, b) {
  const x = Math.abs(b.x), z = Math.abs(b.z), s = Math.sign(b.x);
  if (x > HX) { // in a goal: the net takes the speed
    if (!world.events.some((e) => e.type === 'goal')) world.events.push({ type: 'goal', side: b.x > 0 ? 0 : 1, speed: Math.hypot(b.vx, b.vz) });
    world.bend = 0;
    if (x > HX + DEEP - b.r) { b.x = s * (HX + DEEP - b.r); b.vx *= -0.1; b.vz *= 0.3; }
    if (z > GOAL - b.r) { b.z = Math.sign(b.z) * (GOAL - b.r); b.vz *= -0.2; }
    if (b.y > BAR - 2 * b.r) { b.y = BAR - 2 * b.r; b.vy = Math.min(0, b.vy); }
    b.vx *= 0.985; b.vz *= 0.985;
    return;
  }
  if (x > HX - b.r && z < GOAL) {
    if (b.y + 2 * b.r > BAR) { // the bar, or over it
      if (b.y < BAR + 0.01 && b.vx * s > 0) { world.events.push({ type: 'post', speed: Math.abs(b.vx) }); b.x = s * (HX - b.r); b.vx *= -0.6; world.bend = 0; } else bounce(world, b, 'x', HX - b.r, 0.7);
      return;
    }
    for (const p of POSTS) {
      const px = b.x - p.x, pz = b.z - p.z, far = Math.hypot(px, pz);
      if (far >= b.r || !far) continue;
      const nx = px / far, nz = pz / far, v = b.vx * nx + b.vz * nz;
      b.x = p.x + nx * b.r; b.z = p.z + nz * b.r;
      if (v < 0) { b.vx -= 1.7 * v * nx; b.vz -= 1.7 * v * nz; world.bend = 0; world.events.push({ type: 'post', speed: -v }); }
    }
    return;
  }
  if (x > HX - b.r) bounce(world, b, 'x', HX - b.r, 0.7);
  if (z > HZ - b.r) bounce(world, b, 'z', HZ - b.r, 0.7);
}
function keep(world, b) { // the keeper of the goal the ball is going to
  if (world.time < KEEPER.wait || Math.abs(b.x) > HX || Math.abs(b.vx) < 0.02) return;
  const d = world.discs[keeperOf(b.vx > 0 ? 1 : 0)], way = (d.x - b.x) / b.vx;
  if (d.id === world.by || way < 0) return;
  const to = clamp(b.z + b.vz * way, GOAL - 0.01), most = KEEPER.speed * STEP;
  d.z += clamp(to - d.z, most);
}
export function tick(world) {
  const { discs } = world, [b] = discs;
  world.time += STEP;
  const flies = b.y > 0 || b.vy > 0;
  if (flies) {
    b.vy -= GRAVITY * STEP; b.y += b.vy * STEP;
    if (b.y <= 0) {
      b.y = 0;
      world.events.push({ type: 'land', speed: -b.vy, x: b.x, z: b.z });
      if (b.vy < -0.16) { b.vy *= -0.45; b.vx *= 0.82; b.vz *= 0.82; world.bend *= 0.5; } else b.vy = 0;
    }
  }
  const v = Math.hypot(b.vx, b.vz);
  if (v) {
    const a = world.bend * v * STEP, cos = Math.cos(a), sin = Math.sin(a), left = Math.max(0, v - (flies ? AIR : ROLL) * STEP) / v;
    const vx = b.vx * cos - b.vz * sin;
    b.vz = (b.vx * sin + b.vz * cos) * left; b.vx = vx * left;
    if (!flies && v * left < REST) b.vx = b.vz = 0;
    b.x += b.vx * STEP; b.z += b.vz * STEP;
  }
  keep(world, b);
  if (b.y < CARD.high && Math.abs(b.x) < HX) for (let i = 1; i < discs.length; i++) {
    const d = discs[i], x = b.x - d.x, z = b.z - d.z, near = b.r + d.r, d2 = x * x + z * z;
    if (d2 >= near * near || (i === world.by && world.time < 0.25)) continue;
    const far = Math.sqrt(d2) || 1e-9, nx = x / far, nz = z / far, into = b.vx * nx + b.vz * nz;
    b.x = d.x + nx * near; b.z = d.z + nz * near;
    if (into >= 0) continue;
    const back = isKeeper(i) ? 1.15 : 1.5; // a keeper smothers it
    b.vx -= back * into * nx; b.vz -= back * into * nz;
    world.bend = 0;
    world.events.push({ type: 'card', id: i, speed: -into });
  }
  edges(world, b);
}
export const done = (world) => scored(world) !== null && Math.hypot(ballOf(world).vx, ballOf(world).vz) < 0.06 && ballOf(world).y < 0.01;

export function tryKick(world, shot) {
  const w = copyWorld(world);
  kick(w, shot);
  while (!still(w) && w.time < 12 && scored(w) === null) tick(w);
  return w;
}
// The way the ball will go, until it lands or meets something: { points: [[x, y, z]], land }.
export function flight(world, shot, reach = 0.45) {
  const w = copyWorld(world), [b] = w.discs, points = [[b.x, b.y, b.z]], flies = KINDS[shot.kind].up > 0;
  kick(w, shot);
  let land = null, way = 0, then = [b.x, b.z];
  while (!still(w) && w.time < 4) {
    tick(w);
    way += Math.hypot(b.x - then[0], b.z - then[1]); then = [b.x, b.z];
    points.push([b.x, b.y, b.z]);
    const e = w.events[1];
    if (e?.type === 'land') land = { x: e.x, z: e.z };
    if (e || (!flies && way >= reach)) break;
  }
  return { points, land };
}
