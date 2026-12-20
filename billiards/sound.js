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

// People clapping: n of them, for a while.
function clap(n, seconds) {
  if (!ctx || muted || ctx.state !== 'running' || !n) return;
  knock({ tone: 900, decay: 0.03, volume: 0.011, hiss: 0.1 }); // makes the noise
  const out = ctx.createGain(), band = ctx.createBiquadFilter();
  band.type = 'bandpass'; band.Q.value = 0.9; band.frequency.value = 1500;
  out.gain.value = 0.22;
  band.connect(out).connect(ctx.destination);
  for (let p = 0; p < n; p++) {
    const pace = 0.2 + Math.random() * 0.06, start = 0.1 + Math.random() * 0.25;
    for (let t = start; t < seconds; t += pace * (0.92 + Math.random() * 0.16)) {
      const s = ctx.createBufferSource(), g = ctx.createGain(), at = ctx.currentTime + t;
      s.buffer = noise;
      s.playbackRate.value = 0.8 + p * 0.12 + Math.random() * 0.1;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(1 - (0.7 * t) / seconds, at + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      s.connect(g).connect(band);
      s.start(at, Math.random() * 0.15);
      s.stop(at + 0.06);
    }
  }
}

const vary = () => 0.94 + Math.random() * 0.12;
// v: how hard, in metres a second
export const sounds = {
  clap,
  cue: (v) => knock({ tone: 520 * vary(), decay: 0.07, volume: 0.12 + v * 0.04, hiss: 0.8 }),
  hit: (v) => knock({ tone: 1900 * vary(), decay: 0.045, volume: Math.min(0.4, v * 0.1), hiss: 0.3 }),
  cushion: (v) => knock({ tone: 130 * vary(), decay: 0.11, volume: Math.min(0.4, v * 0.09), hiss: 0.6 }),
  pot: () => {
    knock({ tone: 210 * vary(), decay: 0.16, volume: 0.35, hiss: 0.9 });
    setTimeout(() => knock({ tone: 320 * vary(), decay: 0.08, volume: 0.16, hiss: 0.5 }), 130);
  },
};
