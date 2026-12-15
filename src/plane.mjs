import { encode, ids } from "./code.mjs";

// The first two questions act as coordinates. Any permutation of three
// values is affine mod 3, so both remaining families are diagonals, even
// after shuffling all the labels. Never use the solution to draw the map.
export function plane(rounds) {
  const grid = ids
    .map((id) => ({ id, word: encode(rounds, id) }))
    .sort((a, b) => 3 * (a.word[0] - b.word[0]) + a.word[1] - b.word[1]);
  const lines = rounds.map((choices, r) =>
    choices.map((_, n) => {
      const hits = grid.flatMap(({ word }, i) => (word[r] === n ? [i] : []));
      if (hits.length !== 3) throw Error("A line must have three points");
      const d = r === 0 ? [1, 0] : r === 1 ? [0, 1] : [(hits[1] - hits[0]) % 3 === 1 ? 1 : -1, 1];
      const segments = hits.map((i) => {
        const x = 2 * (i % 3) + 1,
          y = 2 * Math.floor(i / 3) + 1;
        return [x - d[0], y - d[1], x + d[0], y + d[1]];
      });
      return { hits, segments };
    }),
  );
  return { grid, lines };
}

export function overlap(grid, notes) {
  return grid.filter(({ word }) => notes.every((v, i) => v === null || word[i] === v));
}
