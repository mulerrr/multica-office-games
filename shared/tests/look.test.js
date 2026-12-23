import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeLook, metres, turnedMetres } from '../look.js';

const span = (g, k) => { const v = Array.from({ length: g.attributes.uv.count }, (_, i) => g.attributes.uv.getComponent(i, k)); return Math.max(...v) - Math.min(...v); };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('texture coordinates are metres, with the grain along the chosen axis', () => {
  near(span(metres(new THREE.BoxGeometry(2, 0.1, 0.3), 'x'), 0), 2);
  const post = metres(new THREE.BoxGeometry(0.1, 0.6, 0.2), 'y');
  near(span(post, 0), 0.6); near(span(post, 1), 0.2);
  const cue = turnedMetres(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 12), 0.06, 0.7);
  near(span(cue, 0), 0.7); near(span(cue, 1), 0.06);
});

test('no look, or one that cannot be read, means the classic one', async () => {
  assert.equal(await makeLook(undefined, {}), null);
  const { warn } = console;
  console.warn = () => {};
  try { assert.equal(await makeLook({ models: {}, textures: {}, materials: {} }, {}), null); } finally { console.warn = warn; }
});
