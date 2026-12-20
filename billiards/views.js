// The ways to look at the table, and gliding from one to the other.
import * as THREE from 'three';
import { OUT_X, OUT_Z, RAIL } from './table.js';
import { FLAT } from './aim.js';

const TOP_FOV = 24, GLIDE = 0.55; // seconds
const ease = (t) => t * t * (3 - 2 * t);
const between = (v, m) => Math.max(-m, Math.min(m, v));

export function makeViews(camera) {
  const eye = new THREE.PerspectiveCamera(); // only works out which way to look
  const pose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: TOP_FOV });
  const from = pose(), to = pose();
  let t = 1, last = null, lastSeat = null;
  const look = (x, y, z, lx, ly, lz, fov) => {
    eye.position.set(x, y, z);
    eye.lookAt(lx, ly, lz);
    to.p.copy(eye.position);
    to.q.copy(eye.quaternion);
    to.fov = fov;
  };

  // The whole table, between the things on screen. It stands upright in a narrow window.
  function top(w, h) {
    const tall = w < h, m = w < 720 ? { l: 10, r: 66, t: 100, b: 64 } : { l: 24, r: 104, t: 112, b: 80 };
    const long = 2 * OUT_X + 0.04, short = 2 * OUT_Z + 0.04;
    const perMetre = Math.min((w - m.l - m.r) / (tall ? short : long), (h - m.t - m.b) / (tall ? long : short));
    const height = h / perMetre / 2 / Math.tan(THREE.MathUtils.degToRad(TOP_FOV / 2)) + RAIL;
    const right = (m.r - m.l) / 2 / perMetre, up = (m.t - m.b) / 2 / perMetre; // moves the table into the free part
    to.p.set(tall ? up : right, height, tall ? right : -up);
    to.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, tall ? -Math.PI / 2 : 0));
    to.fov = TOP_FOV;
  }
  // Behind the cue ball. Where the cue must go up (a cushion or a ball behind), the eye goes up too.
  function player(c, dx, dz, lift, aspect) {
    const up = Math.max(0, lift - FLAT), back = 0.36 - up * 0.1, ahead = 0.62 - up * 0.75;
    look(c.x - dx * back, 0.165 + up * 0.42, c.z - dz * back, c.x + dx * ahead, 0.1 - up * 0.15, c.z + dz * ahead, aspect < 1 ? 62 : 46);
  }
  // After the hit: step back and look over the table.
  function watch(c, dx, dz, aspect) {
    look(between(c.x - dx * 0.75, 1.75), 0.62, between(c.z - dz * 0.75, 1.3), c.x * 0.3 + dx * 0.45, 0, c.z * 0.3 + dz * 0.3, aspect < 1 ? 66 : 50);
  }

  return {
    // want: 'top' | 'player' | 'watch'; c: the cue ball; seat: where to watch a shot from,
    // { c, dx, dz } for behind it or { eye, at }, a new one for each shot. Returns true while the camera moves by itself.
    update(dt, want, { c, dx, dz, lift, seat }) {
      const w = innerWidth, h = innerHeight;
      if (want === 'top') top(w, h);
      else if (want === 'player') player(c, dx, dz, lift, w / h);
      else if (seat.eye) look(...seat.eye, ...seat.at, w < h ? 72 : 50);
      else watch(seat.c, seat.dx, seat.dz, w / h);
      if (last !== null && (want !== last || (want === 'watch' && seat !== lastSeat))) {
        from.p.copy(camera.position);
        from.q.copy(camera.quaternion);
        from.fov = camera.fov;
        t = 0;
      }
      last = want;
      lastSeat = seat;
      t = Math.min(1, t + dt / GLIDE);
      const k = ease(t);
      camera.position.lerpVectors(from.p, to.p, k);
      camera.quaternion.slerpQuaternions(from.q, to.q, k);
      camera.fov = from.fov + (to.fov - from.fov) * k;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      return t < 1;
    },
  };
}
