export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const HIT_LINE = 1.05;
export const HIT_REACH = 0.31;
const END_LINE = 1.31;

export const ahead = (player) => player === 0 ? -1 : 1;
export const winner = ([you, rival]) =>
  Math.max(you, rival) >= 11 && Math.abs(you - rival) >= 2 ? Number(rival > you) : null;

export function server([you, rival]) {
  if (you >= 10 && rival >= 10) return (you + rival) % 2;
  return Math.floor((you + rival) / 2) % 2;
}

export function readScore(value) {
  if (!Array.isArray(value) || value.length !== 2 ||
      !value.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isSafeInteger(value[0] + value[1]) || winner(value) !== null) return [0, 0];
  return [...value];
}

// Every legal return bounces once on the receiving side and travels past its end.
export function shot(player, x, target, pace, serve = false, origin) {
  const direction = ahead(player);
  const from = origin ?? -direction * (serve ? 1.16 : HIT_LINE);
  const landing = 0.63 + pace * 0.13;
  const drift = (target - x) / (landing + Math.abs(from));
  const duration = (serve ? 1.03 : 0.91) - pace * 0.37;
  return { player, x, from, drift, landing, duration, serve, time: 0 };
}

export function position(ball) {
  const direction = ahead(ball.player);
  const distance = END_LINE + Math.abs(ball.from);
  const z = ball.from + direction * distance * (ball.time / ball.duration);
  const travel = (z - ball.from) * direction;
  const side = z * direction;
  const bounce = ball.landing + Math.abs(ball.from);
  const arc = (t, lift) => 4 * t * (1 - t) * lift;
  let height;
  if (side >= ball.landing) {
    const t = (side - ball.landing) / (END_LINE + 0.19 - ball.landing);
    height = arc(t, 0.24);
  } else if (ball.serve) {
    const firstBounce = Math.abs(ball.from) - 0.73;
    height = travel < firstBounce
      ? arc(travel / firstBounce, 0.11) + 0.21 * (1 - travel / firstBounce)
      : arc((travel - firstBounce) / (bounce - firstBounce), 0.37);
  } else {
    const t = travel / bounce;
    height = arc(t, 0.3) + 0.23 * (1 - t);
  }
  return { x: ball.x + ball.drift * travel, z, height: Math.max(0, height) + 0.034 };
}

export function canReturn(ball, paddle) {
  const { x, z } = position(ball);
  const side = z * ahead(ball.player);
  return side >= 0.89 && side < END_LINE && Math.abs(x - paddle) <= HIT_REACH;
}

export function aim(ballX, paddleX) {
  return clamp((ballX - paddleX) * 2.8 + paddleX * 0.18, -0.83, 0.83);
}

export function atRacket(ball) {
  return ball.x + ball.drift * (HIT_LINE + Math.abs(ball.from));
}
