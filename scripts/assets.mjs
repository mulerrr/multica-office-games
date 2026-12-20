// npm run assets: copies the office's furniture a game shows into <game>/assets, without the rest
// of the kit, and the people for the games that show them. The models are made in the office repo; run this again after they change there.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize } from '@gltf-transform/functions';

const root = path.resolve(import.meta.dirname, '..');
const office = path.resolve(root, process.env.OFFICE_DIR ?? '../multica-office');
const WANTED = {
  billiards: ['sofa', 'loveseat', 'armchair', 'plant', 'landscape', 'portrait', 'chalkboard', 'dartboard', 'arcade_0', 'arcade_1', 'shelf', 'window', 'clock', 'rug', 'stool', 'gametable'],
  karambol: ['carrom'],
  'tepuk-bola': ['tapfootball'],
};

const PEOPLE = ['billiards'];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [game, pieces] of Object.entries(WANTED)) {
  const doc = await io.read(path.join(office, 'public/models/office-kit.glb'));
  const found = new Set();
  for (const node of doc.getRoot().listScenes()[0].listChildren()) {
    const name = node.getName().replace('mod_', '');
    if (pieces.includes(name)) { found.add(name); continue; }
    const gone = [];
    node.traverse((n) => gone.push(n)); // with everything below it
    for (const n of gone) n.dispose();
  }
  const missing = pieces.filter((p) => !found.has(p));
  if (missing.length) throw new Error(`The office kit has no ${missing.join(', ')}`);
  await write(doc, game, 'room.glb');
}
for (const game of PEOPLE) await write(await io.read(path.join(office, 'public/models/characters.glb')), game, 'people.glb');

async function write(doc, game, file) {
  await doc.transform(prune(), dedup(), quantize());
  const out = path.join(root, game, 'assets', file);
  const bytes = await io.writeBinary(doc);
  fs.writeFileSync(out, bytes);
  console.log(`${out}: ${Math.round(bytes.length / 1024)} KB`);
}
