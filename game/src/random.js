// Seeded PRNG (splitmix32). Every procedural choice in Dusk Post flows from
// one of these streams so a route, its islands and its weather are identical
// on every run with the same seed — screenshots and replays reproduce exactly.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
    return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(lo, hi) { return lo + next() * (hi - lo); },
    int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
    // A child stream for one subsystem, so adding decoration never reshuffles gameplay.
    child(tag) {
      let h = state ^ 0x85ebca6b;
      for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 0xc2b2ae35) >>> 0;
      return makeRng(h);
    },
  };
}

// Smooth 1-D value noise from a seeded lattice; used for island silhouettes,
// cloud banks and the sea's ink strokes. Deterministic for a given seed.
export function makeNoise(seed) {
  const rng = makeRng(seed);
  const table = new Float32Array(512);
  for (let i = 0; i < table.length; i++) table[i] = rng.next();
  const at = (i) => table[((i % 512) + 512) % 512];
  return function noise(x) {
    const i = Math.floor(x), f = x - i;
    const u = f * f * (3 - 2 * f);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
