// The agent's thinking, beside the game so the picture never stutters.
import { fromFen } from './engine.js';
import { choose } from './search.js';

onmessage = ({ data: { id, fen, keys, level } }) => postMessage({ id, move: choose(fromFen(fen), keys, level) });
