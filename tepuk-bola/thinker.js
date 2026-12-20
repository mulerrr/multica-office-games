// The opponent's thinking, beside the game so the picture never stutters.
import { choose } from './opponent.js';

onmessage = ({ data: { id, world, match, level } }) => postMessage({ id, shot: choose(world, match, level) });
