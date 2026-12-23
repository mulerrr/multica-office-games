// The corner of the lounge around the table, on all four sides, and its lamps.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import url from './assets/room.glb?url';
import { bytesOf } from './bytes.js';
import { makeLounge } from './lounge.js';
import { COLORS, FLOOR, mesh } from './table.js';

const PI = Math.PI, X = 3.9, Z = 3.5, H = 4.2;

// the furniture, for either look: put(piece, x, z, turned)
function arrange(put) {
  // far end, where the first shot looks
  put('sofa', X - 0.6, -0.1, -PI / 2); put('landscape', X - 0.02, -0.1, -PI / 2); put('dartboard', X - 0.03, -1.8, -PI / 2);
  put('plant', X - 0.5, 1.9); put('plant', X - 0.5, -2.8); put('portrait', X - 0.02, 1.9, -PI / 2);
  // near end
  put('loveseat', -X + 0.6, 0.9, PI / 2); put('shelf', -X + 0.3, -1.2, PI / 2); put('plant', -X + 0.5, 2.6); put('clock', -X + 0.03, 0.9, PI / 2);
  // the long sides
  put('arcade_0', -1.9, -Z + 0.5); put('arcade_1', -0.9, -Z + 0.5); put('window', 1.2, -Z + 0.02); put('stool', 0.4, -Z + 0.6); put('armchair', 2.2, -Z + 0.7);
  put('chalkboard', 1.5, Z - 0.5, PI); put('window', -1.2, Z - 0.02, PI); put('armchair', -0.4, Z - 0.7, PI); put('plant', -2.2, Z - 0.5);
}

function planks() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = '#1c0f08'; x.fillRect(0, 0, 1024, 1024);
  for (let row = 0; row < 8; row++) {
    const start = (row * 397) % 340;
    for (let i = -1; i < 4; i++) {
      x.fillStyle = `hsl(20 45% ${21 + ((row * 5 + ((i + 3) % 3) * 3) % 7) * 0.9}%)`;
      x.fillRect(start + i * 341.33, row * 128, 338, 124);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.2, 2.9);
  t.anisotropy = 8;
  return t;
}

async function classicRoom(renderer, scene) {
  scene.background = new THREE.Color('#1c0f08');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const room = new THREE.Group();
  scene.add(room);
  const std = (color, roughness, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  mesh(new THREE.PlaneGeometry(2 * X, 2 * Z).rotateX(-PI / 2), std('#ffffff', 0.6, { map: planks() }), room, [0, FLOOR, 0], false);
  const green = std('#1c5338', 0.9), wood = std(COLORS.wood, 0.45), dark = std(COLORS.dark, 0.55);
  for (const [x, z, ry, long] of [[X, 0, -PI / 2, 2 * Z], [-X, 0, PI / 2, 2 * Z], [0, -Z, 0, 2 * X], [0, Z, PI, 2 * X]]) {
    const wall = new THREE.Group(); // faces +z
    wall.position.set(x, FLOOR, z);
    wall.rotation.y = ry;
    room.add(wall);
    mesh(new THREE.PlaneGeometry(long, H), green, wall, [0, H / 2, 0], false);
    mesh(new THREE.BoxGeometry(long, 1.05, 0.06), wood, wall, [0, 0.52, 0.03], false);
    mesh(new THREE.BoxGeometry(long, 0.07, 0.1), dark, wall, [0, 1.07, 0.05], false);
    const n = Math.floor(long / 0.6), panels = new THREE.InstancedMesh(new THREE.BoxGeometry(0.48, 0.78, 0.02), dark, n);
    for (let i = 0; i < n; i++) panels.setMatrixAt(i, new THREE.Matrix4().setPosition((i - (n - 1) / 2) * 0.6, 0.52, 0.062));
    panels.receiveShadow = true;
    wall.add(panels);
  }

  const kit = (await new GLTFLoader().parseAsync(await bytesOf(url), '')).scene;
  kit.traverse((m) => { if (m.isMesh && m.material.emissiveIntensity > 0.4) m.material.emissiveIntensity = 0.4; }); // the arcade screens are for a brighter room
  const put = (name, x, z, ry = 0) => {
    const piece = kit.getObjectByName(`mod_${name}`).clone();
    const place = new THREE.Group(); // the model keeps the scale it carries
    piece.position.set(0, 0, 0);
    place.add(piece);
    place.position.set(x, FLOOR, z);
    place.rotation.y = ry;
    place.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
    room.add(place);
  };
  arrange(put);
}

export async function makeRoom(renderer, scene, look = null) {
  const sun = look ? makeLounge(renderer, scene, look, { X, Z, FLOOR, arrange }) : null;
  if (!look) await classicRoom(renderer, scene);

  scene.add(new THREE.HemisphereLight('#ffe6c4', '#5a3018', 0.5));
  const lamp = (x, y, z, power, angle, soft, target) => {
    const l = new THREE.SpotLight('#ffd9a0', power, 0, angle, soft, 2);
    l.position.set(x, y, z);
    l.target.position.set(...target);
    scene.add(l, l.target);
    return l;
  };
  const lamps = [-0.62, 0.62].map((x) => { // the two over the table; only they cast shadows
    const l = lamp(x, 1.75, 0, 4.4, 1, 0.75, [x, 0, 0]);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.radius = 4;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.004;
    l.shadow.camera.near = 0.5;
    l.shadow.camera.far = 4;
    return l;
  });
  lamp(1.2, 2.4, 0, 22, 0.9, 0.8, [3.2, -0.2, 0]);
  lamp(-1.2, 2.4, 0, 22, 0.9, 0.8, [-3.2, -0.2, 0]);
  lamp(0, 2.4, -0.9, 20, 1, 0.8, [0, -0.2, -2.9]);
  lamp(0, 2.4, 0.9, 20, 1, 0.8, [0, -0.2, 2.9]);
  lamps.sun = sun; // realistic only: its shadows are drawn when asked for
  return lamps;
}
