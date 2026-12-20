// Aiming: the way the ball will fly, a cross where it lands, and the pull behind it.
import * as THREE from 'three';
import { BALL, flight } from './pitch.js';

const DOTS = 26;
export function makeAimer(board) {
  const paint = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const white = paint('#fff8e2', 0.95), gold = paint('#ffd27a', 1), pull = paint('#8fcf4f', 0.95);
  const add = (m) => { m.visible = false; m.renderOrder = 2; board.add(m); return m; };
  const dots = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.0036, 10, 8), white, DOTS));
  dots.frustumCulled = false;
  const cross = add(new THREE.Group());
  for (const a of [1, -1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0008, 0.006), gold); m.rotation.y = (a * Math.PI) / 4; m.renderOrder = 2; cross.add(m); }
  const back = add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.0006, 0.006).translate(0.5, 0, 0), pull)), tip = add(new THREE.Mesh(new THREE.CircleGeometry(0.011, 24).rotateX(-Math.PI / 2), pull));
  const low = new THREE.Color('#8fcf4f'), mid = new THREE.Color('#f2c94c'), high = new THREE.Color('#ef5a3c'), at = new THREE.Matrix4();
  const all = [dots, cross, back, tip];
  return {
    hide() { for (const m of all) m.visible = false; },
    show(world, ball, dx, dz, power, { shot, full }) {
      const { points, land } = flight(world, { ...shot, power: Math.max(0.03, power) });
      // the same distance between the dots, also while it climbs
      let way = 0;
      const ways = points.map((p, i) => (way += i ? Math.hypot(...p.map((v, n) => v - points[i - 1][n])) : 0)), gap = Math.max(0.017, way / DOTS);
      let n = 0;
      for (let i = 0, next = BALL.r + 0.008; i < points.length && n < DOTS; i++) {
        if (ways[i] < next) continue;
        const [x, y, z] = points[i];
        dots.setMatrixAt(n++, at.makeTranslation(x, y + BALL.r, z));
        next += gap;
      }
      dots.count = n; dots.instanceMatrix.needsUpdate = true; dots.visible = n > 0;
      cross.visible = !!land;
      if (land) cross.position.set(land.x, 0.003, land.z);
      pull.color.lerpColors(power < 0.5 ? low : mid, power < 0.5 ? mid : high, power < 0.5 ? power * 2 : power * 2 - 1);
      const from = BALL.r + 0.004, long = power * full + BALL.r;
      back.visible = tip.visible = long > from + 0.004;
      back.position.set(ball.x - dx * from, 0.004, ball.z - dz * from); back.rotation.y = Math.atan2(dz, -dx); back.scale.set(Math.max(0.001, long - from), 1, 1);
      tip.position.set(ball.x - dx * long, 0.0045, ball.z - dz * long);
    },
  };
}
