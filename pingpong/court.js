import * as THREE from 'three';
import { makeStage } from '../shared/stage.js';
import { metres, turnedMetres } from '../shared/look.js';
import { HIT_LINE, clamp } from './rally.js';
import kit from './assets/room.glb?url';

const HALF_WIDTH = 0.7625, HALF_LENGTH = 1.37;
const RACKET_Y = 0.19, HIT_Z = HIT_LINE * HALF_LENGTH;
const COLOURS = ['#d34832', '#519ad0'];

export async function makeCourt({ opponent, watchers, sent }) {
  const stage = await makeStage({
    kit, piece: 'pingpong', sent, height: 0.76, size: [2.35, 3.65], rotation: Math.PI / 2, opponent, watchers,
    places: { rival: [0.35, -1.97], seats: [[1.43, -1.37], [-1.4, -1.35], [1.9, 0.15], [-1.9, 0.25]] },
    seat(player, tall) {
      const side = player ? -1 : 1;
      return {
        eye: [0, tall ? 1.53 : 0.85, (tall ? 2.63 : 2.72) * side],
        at: [0, 0.01, -0.53 * side],
        fov: tall ? 62 : 45,
      };
    },
    spin: () => 0,
  });

  const { look } = stage;
  const material = (color, roughness = 0.57) => new THREE.MeshStandardMaterial({ color, roughness });
  const worn = (name, tint, more, plain) => (look ? look.material(name, tint, more) : plain);
  const mesh = (geometry, paint, parent) => {
    const object = new THREE.Mesh(geometry, paint);
    parent.add(object);
    object.castShadow = true;
    return object;
  };

  const cords = [];
  for (let i = -34; i <= 34; i++) cords.push(i * 0.025, 0.009, 0, i * 0.025, 0.15, 0);
  for (let i = 1; i <= 6; i++) cords.push(-0.85, i * 0.023, 0, 0.85, i * 0.023, 0);
  const net = new THREE.BufferGeometry();
  net.setAttribute('position', new THREE.Float32BufferAttribute(cords, 3));
  stage.board.add(new THREE.LineSegments(net, new THREE.LineBasicMaterial({ color: '#ddd1b5' })));
  mesh(metres(new THREE.BoxGeometry(1.7, 0.012, 0.012)), worn('cloth', '#fff1d3', { tile: 0.04 }, material('#fff1d3')), stage.board).position.y = 0.147;

  const ball = mesh(new THREE.SphereGeometry(0.03, 20, 12), material('#ffcc72', 0.28), stage.board);
  ball.material.emissive.set('#764718');
  ball.material.emissiveIntensity = 0.38;
  let rim = new THREE.CylinderGeometry(0.118, 0.118, 0.021, 36).rotateX(Math.PI / 2).scale(1, 1.15, 1);
  let face = new THREE.CylinderGeometry(0.106, 0.106, 0.027, 36).rotateX(Math.PI / 2).scale(1, 1.15, 1);
  const handle = turnedMetres(look ? new THREE.CapsuleGeometry(0.027, 0.094, 10, 28) : new THREE.CapsuleGeometry(0.027, 0.094, 4, 10), 0.17, 0.18);
  const wood = worn('oak', '#e8c49a', { roughness: 0.55 }, material('#ad7544')), edge = worn('walnut', '#ffffff', {}, material('#4b2819'));
  if (look) { rim = metres(rim, 'y'); face = metres(face, 'y'); }
  const rackets = COLOURS.map((colour, player) => {
    const paddle = new THREE.Group();
    paddle.rotation.set(player ? -0.18 : 0.18, 0, player ? -0.32 : 0.32);
    paddle.position.z = player ? -HIT_Z : HIT_Z;
    paddle.position.y = RACKET_Y;
    stage.board.add(paddle);
    mesh(handle, wood, paddle).position.y = -0.144;
    mesh(rim, edge, paddle);
    const grip = mesh(face, worn('rubber', '#ffffff', { color: colour, tile: 0.05, roughness: 0.6 }, material(colour)), paddle);
    grip.material.emissive.set(colour);
    return { paddle, grip };
  });
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.081, 0.006, 8, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd27a', depthWrite: false }),
  );
  stage.board.add(ring);

  return {
    canvas: stage.canvas,
    move(clientX) {
      const [middle] = stage.onScreen(0, HIT_Z, RACKET_Y);
      const [right] = stage.onScreen(HALF_WIDTH, HIT_Z, RACKET_Y);
      return Math.abs(right - middle) > 1 ? clamp((clientX - middle) / (right - middle), -1.18, 1.18) : 0;
    },
    react() { stage.people.react('clap'); },
    run(frame) {
      stage.run((dt) => {
        const state = frame(dt);
        const { paddles, ball: location, marker, view } = state;
        let changed = ball.visible !== !!location || ring.visible !== !!marker;
        ball.visible = !!location;
        ring.visible = !!marker;
        if (location) {
          ball.position.set(location.x * HALF_WIDTH, location.height * 0.78, location.z * HALF_LENGTH);
          changed = true;
        }
        if (marker) ring.position.set(marker.x * HALF_WIDTH, 0.007, marker.player ? -1.31 : 1.31);
        rackets.forEach(({ paddle, grip }, player) => {
          const x = paddles[player] * HALF_WIDTH;
          if (paddle.position.x !== x) changed = true;
          paddle.position.x = x;
          grip.material.emissiveIntensity = marker?.player === player && marker.ready ? 0.65 : 0;
        });
        if (changed) stage.redraw();
        return {
          view: view === 'table' ? 'top' : 'table',
          player: view === 'second' ? 1 : 0,
          look: ball.visible ? ball.position : { x: 0, z: 0 },
        };
      });
    },
  };
}
