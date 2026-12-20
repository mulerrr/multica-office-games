// Short knocks made in code; nothing to load.
let ctx = null, noise = null, muted = false;

export function wake() { // browsers allow sound only after a click
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
}
export const setMuted = (m) => { muted = m; };

function knock({ tone, decay, volume, hiss }) {
  if (!ctx || muted || ctx.state !== 'running' || volume < 0.01) return;
  const t = ctx.currentTime, out = ctx.createGain();
  out.gain.setValueAtTime(volume, t);
  out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  out.connect(ctx.destination);
  for (const [f, part] of [[tone, 1], [tone * 2.7, 0.4]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, t + decay);
    g.gain.value = part;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay);
  }
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  low.frequency.value = Math.min(12000, tone * 6);
  g.gain.value = hiss;
  s.connect(low).connect(g).connect(out);
  s.start(t);
  s.stop(t + decay);
}

const vary = () => 0.94 + Math.random() * 0.12;
// v: how hard, in metres a second
export const sounds = {
  cue: (v) => knock({ tone: 520 * vary(), decay: 0.07, volume: 0.12 + v * 0.04, hiss: 0.8 }),
  hit: (v) => knock({ tone: 1900 * vary(), decay: 0.045, volume: Math.min(0.4, v * 0.1), hiss: 0.3 }),
  cushion: (v) => knock({ tone: 130 * vary(), decay: 0.11, volume: Math.min(0.4, v * 0.09), hiss: 0.6 }),
  pot: () => {
    knock({ tone: 210 * vary(), decay: 0.16, volume: 0.35, hiss: 0.9 });
    setTimeout(() => knock({ tone: 320 * vary(), decay: 0.08, volume: 0.16, hiss: 0.5 }), 130);
  },
};
