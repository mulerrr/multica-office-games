// The realistic look: the office's own models and materials, which it sends along when that theme is
// chosen (multica-office/src/gameLook.js). Without it a game shows the classic look from its own file.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const COLOURS = ['map']; // the other textures are measurements, not colours

// sent: { models: { kit, people, games }, textures, materials } with the files' bytes. Gives null when
// there is none or it cannot be read, as a game in the classic look is better than no game.
export async function makeLook(sent, renderer) {
  if (!sent) return null;
  try { return await read(sent, renderer); } catch (e) { console.warn('The realistic look could not be read:', e); return null; }
}

async function read({ models, textures, materials }, renderer) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const open = async (bytes) => (await loader.parseAsync(bytes, '')).scene;
  const [kit, games, people, pictures] = await Promise.all([
    open(models.kit), open(models.games), open(models.people),
    Promise.all(Object.entries(textures).map(async ([name, bytes]) => [name, await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none' })])).then(Object.fromEntries),
  ]);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()), sheets = new Map(), made = new Map();

  // tile: the metres it covers
  function sheet(name, tile = 1, use = 'map') {
    if (!name) return null;
    const [w, h = w] = [tile].flat(), key = `${name} ${w} ${h} ${use}`;
    if (!sheets.has(key)) {
      const t = new THREE.Texture(pictures[name]);
      t.flipY = false;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / w, 1 / h);
      t.anisotropy = anisotropy;
      t.colorSpace = COLOURS.includes(use) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.needsUpdate = true;
      sheets.set(key, t);
    }
    return sheets.get(key);
  }
  function make(name, more) {
    if (name === 'arcade' || name === 'outside') return new THREE.MeshBasicMaterial({ name, map: sheet(name), color: new THREE.Color(...(name === 'arcade' ? [0.9, 0.9, 0.9] : [1.5, 1.3, 1.05])), ...more });
    const { map, normal, rough, tile, normalTile = tile, bump = 1, ...rest } = { ...materials[name], ...more };
    const m = new THREE.MeshStandardMaterial({ name, ...rest, map: sheet(map, tile), normalMap: sheet(normal, normalTile, 'normal'), roughnessMap: sheet(rough, tile, 'rough') });
    m.normalScale.set(bump, -bump);
    return m;
  }
  const CLOSE = { paintmetal: { roughness: 0.75 } }; // the lamps hang low over a table: less glare than in the office
  const worn = (name) => { if (!made.has(name)) made.set(name, make(name, { vertexColors: true, ...CLOSE[name] })); return made.get(name); };
  function piece(name, from = kit) {
    const node = from.getObjectByName(`mod_${name}`);
    if (!node) throw new Error(`The office has no realistic ${name}`);
    const copy = node.clone();
    copy.traverse((o) => { if (o.isMesh) o.material = worn(o.material.name); });
    return copy;
  }
  for (const n of ['carrom', 'tapfootball', 'pingpong', 'gametable', 'shirt_0', 'shirt_1']) piece(n, games); // all there, or classic

  return {
    people,
    picture: (name) => pictures[name],
    piece: (name) => piece(name),
    table: (name) => piece(name, games),
    // the paper players as the classic table has them (tepuk-bola/cards.js): five of each side, two leaves a piece
    shirts: () => [0, 1].flatMap((side) => Array.from({ length: 5 }, () => {
      const card = new THREE.Group();
      card.name = 'loose_player';
      for (const s of [-1, 1]) {
        const leaf = new THREE.Group();
        leaf.position.x = s * 0.021;
        leaf.rotation.z = s * 0.28;
        leaf.add(piece(`shirt_${side}`, games));
        card.add(leaf);
      }
      return card;
    })),
    // one of the office's materials for a shape of the game's own; tint: a colour over it. The shape's
    // texture coordinates are metres, with the grain of wood along the first (see metres below). more: other settings than the office's.
    material(name, tint = '#ffffff', more = {}) {
      const m = make(name, more);
      m.color.multiply(new THREE.Color(tint));
      return m;
    },
  };
}

// Texture coordinates in metres, from each side of a shape; along: the axis the grain follows.
export function metres(geometry, along = 'x') {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), k = 'xyz'.indexOf(along);
  for (let i = 0; i < p.count; i += 3) { // a triangle has one side
    const size = [0, 1, 2].map((a) => Math.abs(n.getComponent(i, a) + n.getComponent(i + 1, a) + n.getComponent(i + 2, a))), out = size.indexOf(Math.max(...size));
    let [a, b] = [0, 1, 2].filter((x) => x !== out);
    if (b === k) [a, b] = [b, a];
    for (let j = i; j < i + 3; j++) { uv[2 * j] = p.getComponent(j, a); uv[2 * j + 1] = p.getComponent(j, b); }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// For something turned on a lathe, whose texture coordinates go once around and once along it.
export function turnedMetres(geometry, around, long) {
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * long, uv.getX(i) * around);
  return geometry;
}
