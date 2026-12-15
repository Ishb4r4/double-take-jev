// The ternary [4,2,3] Hamming code (tetracode), drawn as a game.
// Lines of the affine plane over F3 form 4 parallel classes. Any two
// distinct points share exactly one line, so differ on 3/4 questions.
export const ids = Array.from({ length: 9 }, (_, i) => i);
export const labels = ["A", "B", "C"];

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let n = Math.imul(s ^ (s >>> 15), 1 | s);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function deal(seed) {
  const random = rng(seed);
  const points = shuffled(ids, random);
  const word = points.map((p) => {
    const x = p % 3,
      y = Math.floor(p / 3);
    return [x, y, (x + y) % 3, (x + 3 - y) % 3];
  });
  // Shuffle the order of the questions, the rows and the symbols inside
  // each row. Relabelling never changes pairwise Hamming distances.
  return {
    atlas: shuffled(ids, random),
    rounds: shuffled([0, 1, 2, 3], random).map((k) =>
      shuffled([0, 1, 2], random).map((v) =>
        shuffled(
          ids.filter((i) => word[i][k] === v),
          random,
        ),
      ),
    ),
  };
}

export function encode(rounds, id) {
  return rounds.map((rows) => rows.findIndex((row) => row.includes(id)));
}

export function decode(rounds, answers) {
  if (
    !Array.isArray(answers) ||
    answers.length !== 4 ||
    !Array.from(answers).every((v) => [0, 1, 2].includes(v))
  )
    throw Error("Expected four row selections, each 0, 1 or 2");
  const matches = [];
  for (const id of ids) {
    const word = encode(rounds, id);
    const errors = word.flatMap((v, i) => (v === answers[i] ? [] : [i]));
    if (errors.length <= 1) matches.push({ id, word, corrected: errors[0] ?? null });
  }
  if (matches.length !== 1) throw Error("Invalid codebook");
  return matches[0];
}

// Every possible 4-trit word decodes! A second, spatial reading is essential
// when the one-error assumption may be violated (or the logo may be absent).
export function readBox(box, atlas) {
  if (!box) throw Error("Missing box");
  const { left, top, right, bottom } = box;
  if (![left, top, right, bottom].every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
    throw Error("Box edges must be normalized finite numbers");
  const w = (right - left) * 3,
    h = (bottom - top) * 3;
  const x = (left + right) * 1.5,
    y = (top + bottom) * 1.5;
  if (
    Math.min(w, h) < 0.1 ||
    Math.max(w, h) > 1.18 ||
    Math.abs((x % 1) - 0.5) > 0.4 ||
    Math.abs((y % 1) - 0.5) > 0.4
  )
    throw Error("Box is not centered on a single tile");
  return atlas[Math.floor(x) + 3 * Math.floor(y)];
}

export function crossCheck(deck, rows, spatial, present) {
  const decoded = decode(deck.rounds, rows);
  if (!present) throw Error("No unambiguous logo. No result accepted.");
  if (decoded.id !== spatial) throw Error("Code and spatial reading disagree. No result accepted.");
  return decoded;
}
