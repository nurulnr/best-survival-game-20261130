// A small seeded random number generator (mulberry32) plus the helpers
// the world builder and the game loop reach for. Seeding the world from
// one number keeps every screenshot scene reproducible.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickInRange(rng, low, high) {
  return low + rng() * (high - low);
}

export function pickInt(rng, low, high) {
  return Math.floor(pickInRange(rng, low, high + 1));
}

export function pickFrom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Smoothstep easing: 0 at the low edge, 1 at the high edge, eased between.
export function smoothstep(edgeLow, edgeHigh, value) {
  const t = clamp((value - edgeLow) / (edgeHigh - edgeLow), 0, 1);
  return t * t * (3 - 2 * t);
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
