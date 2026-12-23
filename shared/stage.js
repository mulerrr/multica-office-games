// The room, the people, the table from the office's kit, the cameras and the drawing for a game on a
// small table. The room and the people are the ones made for billiards.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makeLook } from './look.js';
import { bytesOf } from '../billiards/bytes.js';
import { loadPeople } from '../billiards/people.js';
import { makeRoom } from '../billiards/room.js';
import { FLOOR } from '../billiards/table.js';

const TOP_FOV = 24, GLIDE = 0.55;
const ease = (t) => t * t * (3 - 2 * t);

// kit: address of the model; piece: its name among the office's realistic tables; sent: that look, if any; height: the playing surface above the floor; size: [x, z] to fit in the top
// view; places: where people stand; seat(player, tall, watch): { eye, at, fov } of the tilted view, lower to watch the agent, in the
// surface's own measure, and near: { x, z, angle } when the game lets the camera follow (frame's near); spin(player, tall): how far the top view is turned.
export async function makeStage({ kit, piece, sent, height, size, places, seat, spin, opponent, watchers, rotation = 0 }) {
  const canvas = document.getElementById('table');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.02, 30), y = FLOOR + height;
  await document.fonts.load('40px "Lilita One"'); // numbers are painted with it
  const look = await makeLook(sent, renderer); // or null: the classic look
  const lamps = await makeRoom(renderer, scene, look);

  // The table as it stands in the office. Its loose pieces are only for there; the game has its own.
  const model = look?.table(piece) ?? (await new GLTFLoader().parseAsync(await bytesOf(kit), '')).scene.children[0], loose = [];
  model.position.set(0, FLOOR, 0);
  model.rotation.y += rotation;
  model.traverse((o) => { if (o.name.startsWith('loose')) loose.push(o); if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const spare = loose.filter((o) => !o.parent.name.startsWith('loose'));
  for (const o of spare) o.removeFromParent();
  if (look && piece === 'tapfootball') spare.push(...look.shirts());
  scene.add(model);
  const board = new THREE.Group(); // y = 0 is the playing surface
  board.position.y = y;
  scene.add(board);

  const people = await loadPeople(scene, places, look), known = (id) => people.names.includes(id), someone = [...people.names].sort(() => Math.random() - 0.5);
  const rival = known(opponent.character) ? opponent.character : someone[0];
  people.cast(rival, [...new Set(watchers?.filter(known) ?? someone)].filter((id) => id !== rival)); // an older office names nobody
  people.playing(false);

  // ---- the cameras
  const helper = new THREE.PerspectiveCamera(), from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 40 }, to = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 40 };
  let t = 1, last = null;
  function aimCamera(view, player, near) {
    const w = innerWidth, h = innerHeight, tall = w < h;
    if (view !== 'top') {
      const { eye, at, fov } = seat(player, tall, view === 'watch', near);
      helper.position.set(eye[0], eye[1] + y, eye[2]);
      helper.lookAt(at[0], at[1] + y, at[2]);
      to.p.copy(helper.position); to.q.copy(helper.quaternion); to.fov = fov;
      return;
    }
    const a = spin(player, tall), turned = Math.abs(Math.sin(a)) > 0.5, m = w < 720 ? { l: 10, r: 10, t: 130, b: 70 } : { l: 24, r: 24, t: 112, b: 80 };
    const perMetre = Math.min((w - m.l - m.r) / size[turned ? 1 : 0], (h - m.t - m.b) / size[turned ? 0 : 1]), up = (m.t - m.b) / 2 / perMetre;
    to.p.set(-Math.sin(a) * up, y + h / perMetre / 2 / Math.tan(THREE.MathUtils.degToRad(TOP_FOV / 2)), -Math.cos(a) * up);
    to.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, a));
    to.fov = TOP_FOV;
  }
  // Returns true while the camera moves by itself.
  function glide(dt, view, player, near) {
    aimCamera(view, player, near);
    const want = `${view}${player}`;
    if (last !== null && want !== last) { from.p.copy(camera.position); from.q.copy(camera.quaternion); from.fov = camera.fov; t = 0; }
    last = want;
    t = Math.min(1, t + dt / GLIDE);
    const k = ease(t);
    camera.position.lerpVectors(from.p, to.p, k);
    camera.quaternion.slerpQuaternions(from.q, to.q, k);
    camera.fov = from.fov + (to.fov - from.fov) * k;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    return t < 1;
  }

  // ---- less sharp when a PC cannot keep up
  const sharp = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.25), 1, 0.75];
  let blur = 0, slow = 0, dirty = true, gliding = false, busy = false;
  function resize() { renderer.setPixelRatio(sharp[blur]); renderer.setSize(innerWidth, innerHeight, false); dirty = true; }
  addEventListener('resize', resize);
  resize();
  function pace(ms) {
    slow = ms > 24 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow < 45 || blur === sharp.length - 1) return;
    blur += 1; slow = 0;
    if (blur === 2) for (const l of lamps) { l.shadow.mapSize.set(1024, 1024); l.shadow.map?.dispose(); l.shadow.map = null; }
    resize();
  }

  const ray = new THREE.Raycaster(), mark = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), spot = new THREE.Vector3();
  return {
    canvas, board, people, spare, look,
    redraw() { dirty = true; },
    gliding: () => gliding,
    // the place on the playing surface under a point on screen, or null; lift: on a level that much higher
    under(x, py, lift = 0) {
      ray.setFromCamera(mark.set((x / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camera);
      flat.constant = -(y + lift);
      const hit = ray.ray.intersectPlane(flat, spot);
      flat.constant = -y;
      return hit && { x: spot.x, z: spot.z };
    },
    // frame(dt) does the work and returns { view, player, look, near }; it draws only when something changed
    run(frame) {
      let then = performance.now();
      const loop = (now) => {
        requestAnimationFrame(loop);
        const passed = now - then, dt = Math.max(0, Math.min(0.05, passed / 1000));
        then = now;
        if (busy && passed < 250) pace(passed);
        const { view, player, look, near } = frame(dt);
        gliding = glide(dt, view, player, near);
        if (people.update(dt, { look, eye: camera.position, away: view === 'top' })) { dirty = true; if (lamps.sun) lamps.sun.shadow.needsUpdate = true; }
        busy = dirty || gliding;
        if (!busy) return;
        dirty = false;
        renderer.render(scene, camera);
      };
      requestAnimationFrame(loop);
    },
    info: () => ({ blur, busy, draws: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    // where a place on or above the playing surface is on screen
    onScreen(x, z, elevation = 0) { const p = new THREE.Vector3(x, y + elevation, z).project(camera); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; },
  };
}
