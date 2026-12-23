// A game's line to the office. A game runs shut off from the office and the internet; these
// messages are all there is (multica-office/src/gameMessages.js checks them on the other side).
const PROTOCOL = 1;
const inOffice = window.parent !== window;

// onStart({ opponent: { name, portrait, character }, watchers, save, look }) runs once the office is ready.
// character and watchers are looks: names of people in the office's characters.glb. An older office
// does not send them. look: the realistic theme (look.js), when the office wears it.
// Esc closes the game; call exit() for a button that does the same.
export function connect(onStart) {
  const say = inOffice ? (m) => window.parent.postMessage(m, '*') : pretend;
  let started = false;
  const start = ({ opponent, watchers, save, look }) => { if (!started) { started = true; onStart({ opponent, watchers, save, look }); } };
  window.addEventListener('message', (e) => { if (inOffice && e.source === window.parent && e.data?.type === 'start') start(e.data); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') say({ type: 'exit' }); });
  say({ type: 'ready', protocol: PROTOCOL });

  // Opened by itself, without an office: a made-up opponent, and the save in this browser.
  function pretend(m) {
    const key = `save:${location.pathname}`;
    if (m.type === 'ready') setTimeout(() => start({ opponent: { name: 'Basil', portrait: null }, save: JSON.parse(localStorage.getItem(key)) }));
    else if (m.type === 'save') localStorage.setItem(key, JSON.stringify(m.data));
    else console.log('to the office:', m);
  }

  return {
    save: (data) => say({ type: 'save', data }), // any JSON up to 64 KB
    result: (won) => say({ type: 'result', won }), // once per match
    exit: () => say({ type: 'exit' }),
  };
}
