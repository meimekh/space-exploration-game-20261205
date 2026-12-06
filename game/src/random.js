// A seedable generator and the simple draws built on it. One seed lays out the sector, its names
// and its starfield the same way every time, which is what makes the game itself and the staged
// screenshot scenes repeatable.

/** mulberry32: a small, fast generator. The same seed gives the same numbers on every machine. */
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [lo, hi). */
export function range(random, lo, hi) {
  return lo + random() * (hi - lo);
}

/** An integer in [lo, hi]. */
export function int(random, lo, hi) {
  return Math.floor(lo + random() * (hi - lo + 1));
}

/** One element of a non-empty list, chosen by the generator. */
export function pick(random, list) {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

/** True with probability p. */
export function chance(random, p) {
  return random() < p;
}
