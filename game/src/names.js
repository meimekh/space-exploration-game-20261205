// Invented place-names for the sector: a syllable head and tail, plus a greek tag or a numeral
// when two worlds would otherwise share a name. Given a seed it names the same field every time.

const HEADS = [
  'Cor', 'Thal', 'Ny', 'Hal', 'Vor', 'Umb', 'Pel', 'Rhos', 'Cin', 'Mor', 'Zeph', 'Ael',
  'Bram', 'Kel', 'Tir', 'Vex', 'Oss', 'Lyr', 'Quen', 'Dara', 'Sori', 'Mel', 'Ith', 'Vael',
  'Orb', 'Seth', 'Juno', 'Pyr', 'Adr', 'Nim', 'Crisk', 'Ull', 'Dro', 'Sabr', 'Wren', 'Geth',
];
const TAILS = [
  'us', 'ai', 'on', 'ar', 'el', 'ith', 'or', 'yn', 'ex', 'ova', 'ix', 'um', 'era', 'esse',
  'oth', 'ax', 'ir', 'une', 'ell', 'ara', 'is', 'een', 'uka', 'oss',
];
const TAGS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa'];

/** A namer that never repeats itself, so each body in one sector is told apart by name alone. */
export function createNamePlate(random) {
  const used = new Set();
  return function name() {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const base = HEADS[Math.floor(random() * HEADS.length)] + TAILS[Math.floor(random() * TAILS.length)];
      const tag = random() < 0.34 ? ' ' + TAGS[Math.floor(random() * TAGS.length)] : '';
      const full = base + tag;
      if (!used.has(full)) {
        used.add(full);
        return full;
      }
    }
    const fallback = `Object ${used.size + 1}`;
    used.add(fallback);
    return fallback;
  };
}
