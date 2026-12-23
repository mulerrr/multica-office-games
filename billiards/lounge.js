// The same corner of the lounge as room.js, in the realistic look: the office's own floor, walls and
// furniture, the lamps over the table, and the evening sun through one window.
import * as THREE from 'three';

const PI = Math.PI;
const WINDOW = { x: 1.2, w: 1.6, y0: 1.55, y1: 3.75, across: 3, up: 4, bar: 0.05 }; // as in multica-office/src/scene/sun.js
const BEAM = [2, -2.3, 3.1]; // past the table's end, onto the sofa: never on the cloth

// What polished things mirror: a dim warm room, bright windows, the lamps above.
function surroundings(renderer, scene) {
  const room = new THREE.Scene();
  const panel = (colour, glow, w, h, at) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(glow), side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  room.background = new THREE.Color('#2a211a');
  panel('#6b5138', 0.6, 40, 40, [0, 20, 0]);
  panel('#5a3a22', 0.8, 40, 40, [0, -8, 0]);
  panel('#ffc98a', 12, 3, 4.4, [2.4, 4, -9]);
  panel('#ffc98a', 6, 3, 4.4, [-2.4, 4, 9]);
  for (const x of [-2.2, 2.2]) panel('#ffe2b4', 14, 1.5, 1.5, [x, 7, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  room.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
}

// place(piece, x, z, ry) sets a piece of furniture down; arrange(put) is the lounge's furniture (room.js).
export function makeLounge(renderer, scene, look, { X, Z, FLOOR, arrange }) {
  surroundings(renderer, scene);
  scene.environmentIntensity = 0.65;
  renderer.toneMappingExposure = 1.35;
  scene.background = new THREE.Color('#1c0f08');
  const place = (name, x, z, ry = 0, casts = false) => {
    const o = new THREE.Group();
    o.add(look.piece(name));
    o.position.set(x, FLOOR, z);
    o.rotation.y = ry;
    o.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = casts; } });
    scene.add(o);
  };
  place('floor_room', 0, 0);
  // longer than the room: what sticks out is behind the next wall
  place('wall_room', 0, -Z); place('wall_room', 0, Z, PI);
  place('wall_room', X, 0, -PI / 2); place('wall_room', -X, 0, PI / 2);
  arrange(place);

  // The sun, and an unseen wall that lets it in only through the window's panes.
  const { x, w, y0, y1, across, up, bar } = WINDOW, wall = new THREE.Shape([[-14, -4], [14, -4], [14, 14], [-14, 14]].map(([a, b]) => new THREE.Vector2(a, b)));
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < up; j++) {
      const a = x - w / 2 + (i * w) / across + bar / 2, b = x - w / 2 + ((i + 1) * w) / across - bar / 2, c = y0 + (j * (y1 - y0)) / up + bar / 2, d = y0 + ((j + 1) * (y1 - y0)) / up - bar / 2;
      wall.holes.push(new THREE.Path([[a, c], [b, c], [b, d], [a, d]].map(([p, q]) => new THREE.Vector2(p, q))));
    }
  }
  const shade = new THREE.Mesh(new THREE.ShapeGeometry(wall), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  shade.position.set(0, FLOOR, -Z - 0.4);
  shade.castShadow = true;
  scene.add(shade);
  const sun = new THREE.DirectionalLight('#ffbd78', 15), at = new THREE.Vector3(x, FLOOR + (y0 + y1) / 2, -Z), beam = new THREE.Vector3(...BEAM).normalize();
  sun.position.copy(at).addScaledVector(beam, -12);
  sun.target.position.copy(at).addScaledVector(beam, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.1, far: 26 });
  sun.shadow.autoUpdate = false; // only when somebody moves (shadowsOf)
  sun.shadow.needsUpdate = true;
  scene.add(sun, sun.target);
  return sun;
}
