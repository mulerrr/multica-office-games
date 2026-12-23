// The agents around the table: your opponent with a cue, and the others watching. Every pose is where
// the two hands are, plus how the body and head are turned; the arms follow.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import url from './assets/people.glb?url';
import { bytesOf } from './bytes.js';
import { makeCue } from './aim.js';
import { FLOOR } from './table.js';
import { restFor, standFor, wayTo } from './stand.js';

const SIZE = 1.2; // the office's people are small for a real table
const SPEED = 2.2, SETTLE = 0.5; // metres a second; seconds to bring the cue to the ball
const SEATS = [[2.25, -0.85], [2.05, 1.15], [-2.15, -1.1], [-1.1, 1.95]]; // the watchers; the first shot looks at two of them
const GRIP = 0.075; // from the wrist to the middle of the fist
const UP = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);
const turned = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Hands in the body's own measure: x to its left, y up, z forward. t: seconds since it began.
const IDLE = { L: [0.25, 0.49, 0.04], R: [-0.25, 0.49, 0.04], lean: 0, tilt: 0, yaw: 0, bob: 0 };
const DOES = {
  clap: (t) => { const gap = 0.03 + 0.1 * Math.abs(Math.sin(t * 10)); return { ...IDLE, L: [gap, 0.86, 0.3], R: [-gap, 0.86, 0.3], tilt: -0.05, bob: 0.008 * Math.abs(Math.sin(t * 5)) }; },
  oh: () => ({ ...IDLE, L: [0.2, 1.2, 0.06], R: [-0.2, 1.2, 0.06], tilt: 0.12, lean: -0.06 }),
  cheer: (t) => { const s = Math.sin(t * 9); return { ...IDLE, L: [0.27 + 0.04 * s, 1.31, 0.06], R: [-0.27 + 0.04 * s, 1.31, 0.06], tilt: -0.15, bob: 0.07 * Math.abs(s) }; },
  sad: () => ({ ...IDLE, lean: 0.12, tilt: 0.45 }),
  tap: (t) => ({ ...IDLE, bob: 0, tilt: 0.1, tap: 0.05 * Math.abs(Math.sin(t * 8)) }), // the player's applause: the cue on the floor
};
// a flick or a tap at a small table: lean in, the hand goes forward
DOES.flick = (t) => { const k = Math.min(1, t * 3), hit = t > 0.95 && t < 1.15 ? 0.09 : 0; return { ...IDLE, R: [-0.12, 0.55 + 0.28 * k, 0.1 + 0.26 * k + hit], lean: 0.3 * k, tilt: 0.2 }; };
const LONG = { flick: 1.6, clap: 1.9, oh: 1.6, cheer: 5, sad: 5, tap: 1.2 };

// places: where the opponent waits and the others stand, at another table than this one
export async function loadPeople(scene, places, look = null) {
  places ??= { rival: [0.55, -1.45], seats: SEATS };
  const all = look?.people ?? (await new GLTFLoader().parseAsync(await bytesOf(url), '')).scene;
  const models = new Map(), paint = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: !look, roughness: look ? 0.7 : 0.8 });
  for (const rig of [...all.children]) models.set(rig.userData.name.replace(/^char_|_rig$/g, ''), rig);

  // ---- one person
  function makePerson(id) {
    const rig = models.get(id), size = rig.scale.x, root = new THREE.Group(), body = new THREE.Group(), joints = {};
    let skin = null;
    rig.scale.setScalar(1);
    root.add(body); body.add(rig); scene.add(root);
    root.scale.setScalar(SIZE * size);
    root.updateMatrixWorld(true);
    const inBody = body.matrixWorld.clone().invert();
    rig.traverse((o) => {
      if (o.isSkinnedMesh) { skin = o; return; }
      if (!o.userData.name) return;
      const rest = new THREE.Quaternion(), at = vec();
      inBody.clone().multiply(o.matrixWorld).decompose(at, rest, vec());
      joints[o.userData.name] = { bone: o, rest, at, undo: new THREE.Quaternion(), now: new THREE.Quaternion() };
    });
    for (const j of Object.values(joints)) j.undo.copy(joints[j.bone.parent.userData.name]?.rest ?? new THREE.Quaternion()).invert();
    skin.material = paint;
    skin.castShadow = skin.receiveShadow = true;
    skin.frustumCulled = false; // its bounds do not follow the pose

    // Turn a joint, in the body's axes, whatever its parent does.
    const q = new THREE.Quaternion();
    const turn = (name, to, parent) => {
      const j = joints[name];
      j.now.copy(to);
      j.bone.quaternion.copy(j.undo).multiply(q.copy(parent ? joints[parent].now : q.identity()).invert()).multiply(to).multiply(j.rest);
    };
    const spin = new THREE.Quaternion(), tip = new THREE.Euler(), shoulder = vec(), hand = vec(), line = vec(), elbow = vec(), pole = vec(), part = vec();
    function arm(side, goal) {
      const s = side === 'L' ? 1 : -1, upper = joints[`upperarm.${side}`], fore = joints[`forearm.${side}`], wrist = joints[`hand.${side}`];
      const a = upper.at.distanceTo(fore.at), b = fore.at.distanceTo(wrist.at) + GRIP;
      shoulder.copy(upper.at).sub(joints.chest.at).applyQuaternion(joints.chest.now).add(joints.chest.at);
      line.copy(goal).sub(shoulder);
      const far = Math.max(0.12, Math.min(a + b - 0.002, line.length()));
      line.normalize();
      hand.copy(shoulder).addScaledVector(line, far);
      const along = (a * a - b * b + far * far) / (2 * far), out = Math.sqrt(Math.max(0, a * a - along * along));
      pole.set(s * 0.6, -0.6, -0.5).addScaledVector(line, -pole.dot(line)).normalize(); // elbows go down, out and back
      elbow.copy(shoulder).addScaledVector(line, along).addScaledVector(pole, out);
      turn(`upperarm.${side}`, spin.setFromUnitVectors(part.copy(fore.at).sub(upper.at).normalize(), line.copy(elbow).sub(shoulder).normalize()), 'chest');
      turn(`forearm.${side}`, spin.setFromUnitVectors(part.copy(wrist.at).sub(fore.at).normalize(), line.copy(hand).sub(elbow).normalize()), `upperarm.${side}`);
    }

    const now = { L: vec(...IDLE.L), R: vec(...IDLE.R), lean: 0, tilt: 0, yaw: 0, bob: 0, pitch: 0 };
    const p = {
      root, body, now, way: [], yaw: 0, face: 0, does: null, since: 0, glance: 0, wait: 2 + Math.random() * 7, stepping: 0,
      put(x, z, yaw) { root.position.set(x, FLOOR, z); p.yaw = p.face = yaw; p.way = []; },
      // one step towards a pose; true while anything still moves
      pose(want, dt, quick = 9) {
        const k = 1 - Math.exp(-quick * dt);
        let left = 0;
        for (const s of ['L', 'R']) { part.set(...want[s]); left = Math.max(left, now[s].distanceTo(part)); now[s].lerp(part, k); }
        for (const n of ['lean', 'tilt', 'yaw', 'bob', 'pitch']) { const d = (want[n] ?? 0) - now[n]; left = Math.max(left, Math.abs(d)); now[n] += d * k; }
        return left > 0.004;
      },
      // turns the bones to the pose of now
      apply() {
        const step = p.stepping ? Math.sin(p.stepping * 9) * 0.6 : 0, lift = p.stepping ? Math.cos(p.stepping * 9) : 0;
        root.rotation.y = p.yaw;
        body.rotation.x = now.pitch;
        body.position.y = now.bob + (p.stepping ? Math.abs(step) * 0.05 : 0);
        for (const [side, a] of [['L', step], ['R', -step]]) {
          turn(`thigh.${side}`, spin.setFromEuler(tip.set(a, 0, 0)));
          turn(`shin.${side}`, spin.setFromEuler(tip.set(a + Math.max(0, side === 'L' ? -lift : lift) * 0.8, 0, 0)), `thigh.${side}`);
        }
        turn('chest', spin.setFromEuler(tip.set(now.lean, 0, 0)));
        turn('head', spin.setFromEuler(tip.set(now.tilt, now.yaw, 0)).premultiply(joints.chest.now), 'chest');
        arm('L', now.L); arm('R', now.R);
      },
      // a place in the world, in the body's measure
      inside(point, pitch = now.pitch) {
        body.rotation.x = pitch; root.rotation.y = p.yaw;
        root.updateMatrixWorld(true);
        return body.worldToLocal(point);
      },
    };
    return p;
  }

  const cue = makeCue(scene, look), shot = { position: vec(), quaternion: new THREE.Quaternion() };
  cue.visible = false;
  let rival = null, watchers = [], plays = false;
  let stand = null, hold = 0; // the place for the shot; how far the cue is from upright (0) to aimed (1)
  let aimed = false, hidden = false;
  const flat = new THREE.Quaternion(), upright = vec(), a = vec(), b = vec();
  const everyone = () => [rival, ...watchers];

  function act(p, does) { p.does = does; p.since = -Math.random() * 0.25; } // not all at once

  // Walks on; true while walking or turning.
  function walk(p, dt) {
    const [to] = p.way, at = p.root.position;
    let want = p.face;
    if (to) {
      const x = to.x - at.x, z = to.z - at.z, d = Math.hypot(x, z), step = SPEED * dt;
      if (d <= step) { at.x = to.x; at.z = to.z; p.way.shift(); } else { at.x += (x / d) * step; at.z += (z / d) * step; want = Math.atan2(x, z); }
      p.stepping += dt;
    } else p.stepping = 0;
    const d = turned(want - p.yaw);
    p.yaw += d * (1 - Math.exp(-12 * dt));
    return !!to || Math.abs(d) > 0.01;
  }
  // What they do now, as a pose. Between the moments that matter they stand still, so nothing is drawn.
  function poseOf(p, dt, look) {
    const at = p.root.position, to = turned(Math.atan2(look.x - at.x, look.z - at.z) - p.yaw);
    p.wait -= dt;
    if (p.wait < 0 && !calm) { p.glance = p.glance ? 0 : (Math.random() - 0.5) * 1.2; p.wait = p.glance ? 1.2 + Math.random() : 5 + Math.random() * 8; }
    const watching = Math.max(-0.9, Math.min(0.9, to + p.glance));
    if (p.does) {
      p.since += dt;
      if (p.since > LONG[p.does]) p.does = null;
      else if (p.since > 0) { const pose = DOES[p.does](calm ? 0 : p.since); return { ...pose, yaw: watching }; }
    }
    return { ...IDLE, yaw: watching, tilt: 0.12 };
  }

  const holding = (p, dt, pose) => {
    hold = Math.max(0, Math.min(1, hold + (aimed ? dt : -dt) / SETTLE));
    const k = ease(hold), { x, z } = p.root.position, size = p.root.scale.x;
    // upright beside the right foot, butt on the floor
    const right = p.yaw - Math.PI / 2;
    upright.set(x + (Math.sin(right) * 0.3 + Math.sin(p.yaw) * 0.16) * size, FLOOR + 1.45 + (pose.tap ?? 0) + (p.stepping ? 0.05 : 0), z + (Math.cos(right) * 0.3 + Math.cos(p.yaw) * 0.16) * size);
    cue.position.lerpVectors(upright, shot.position, k);
    cue.quaternion.slerpQuaternions(flat, shot.quaternion, k);
    const on = (far, out) => out.set(0, -far, 0).applyQuaternion(cue.quaternion).add(cue.position);
    const grip = 0.66 + ((stand?.grip ?? 1) - 0.66) * k;
    const need = Math.max(0, (stand?.reach ?? 0) - 0.25) * k; // further away: lean more, and from the feet
    const lean = (0.42 + Math.min(0.45, need * 0.9)) * k, pitch = Math.min(0.45, 0.06 * k + need * 0.65);
    const R = p.inside(on(grip, a), pitch), free = pose.L, L = p.inside(on(Math.max(0.2, grip - 0.45), b), pitch);
    return { ...pose, lean: pose.lean * (1 - k) + lean, pitch, tilt: pose.tilt * (1 - k) - (lean + pitch) * 0.75, yaw: pose.yaw * (1 - k), R: [R.x, R.y, R.z], L: free.map((v, i) => v + (L.getComponent(i) - v) * k) };
  };

  return {
    names: [...models.keys()],
    // Once. opponent: a character; others: the characters who watch, each only once
    cast(opponent, others) {
      rival = makePerson(opponent);
      const [rx, rz] = places.rival;
      rival.put(rx, rz, places.seats === SEATS ? 0 : Math.atan2(-rx, -rz));
      watchers = others.slice(0, places.seats.length).map((id, i) => {
        const p = makePerson(id), [x, z] = places.seats[i];
        p.put(x, z, Math.atan2(-x, -z));
        return p;
      });
    },
    // Does the opponent play, or only watch two people?
    playing(yes) { plays = yes; aimed = false; hold = 0; },
    watching: () => watchers.length,
    // Walk to where this shot is taken from.
    go(c, dx, dz) {
      stand = standFor(c, dx, dz);
      aimed = false;
      rival.way = wayTo(rival.root.position, stand);
      rival.face = stand.yaw;
      return stand;
    },
    // Step back, out of the way of a shot from c.
    rest(c) {
      const to = restFor(rival.root.position, c);
      aimed = false;
      rival.way = wayTo(rival.root.position, to);
      rival.face = to.yaw;
    },
    ready: () => hidden || (!rival.way.length && hold === 0),
    // The cue as the aim shows it; from now on the opponent holds it there.
    aim({ position, quaternion }) { shot.position.copy(position); shot.quaternion.copy(quaternion); aimed = true; },
    lower() { aimed = false; },
    // what: clap | oh | cheer | sad | tap
    react(what, own = null) {
      if (DOES[what]) for (const p of watchers) act(p, what);
      if (own) act(rival, own);
    },
    // look: what they watch; eye: the camera; away: from above they would only cover the table.
    // Returns true while something moves that can be seen.
    update(dt, { look, eye, away }) {
      const was = hidden;
      hidden = away;
      let moving = was !== hidden;
      for (const p of everyone()) {
        if (hidden && p.way.length) { const to = p.way.at(-1); p.put(to.x, to.z, p.face); }
        const near = Math.hypot(p.root.position.x - eye.x, p.root.position.z - eye.z) < 1.2; // would fill the picture
        const seen = !hidden && !near;
        if (p.root.visible !== seen) { p.root.visible = seen; moving = true; }
        const goes = walk(p, dt), before = hold;
        let pose = poseOf(p, dt, look);
        if (p === rival && plays) pose = holding(p, dt, { ...pose, ...(p.does === 'cheer' || p.does === 'sad' || p.does === 'tap' ? {} : { R: IDLE.R }) });
        const changes = p.pose(pose, dt, p === rival && hold > 0 ? 25 : 9);
        if (!seen) continue;
        if (goes || changes || p.does || (p === rival && hold !== before)) moving = true;
        p.apply();
      }
      cue.visible = plays && rival.root.visible;
      return moving && !hidden;
    },
    // for the browser checks
    state: () => ({ hidden, hold, people: rival ? everyone().map((p) => ({ x: p.root.position.x, z: p.root.position.z, seen: p.root.visible, does: p.does, walking: p.way.length > 0 })) : [] }),
  };
}
