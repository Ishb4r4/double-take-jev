import { test } from "node:test";
import { strict as assert } from "node:assert";
import { ticket, parseTicket } from "../web/invite.js";
import { duelCase } from "../web/duel.js";
import { deal, decode, encode } from "../src/code.mjs";
test("Friend invitation round-trips one change only, with corruption guard", () => {
  for (const seed of [0, 1, 2, 101, 2 ** 31, 0xffffffff]) {
    const rounds = deal(seed).rounds;
    for (let v = 0; v < 81; v++) {
      const answers = Array.from(v.toString(3).padStart(4, "0"), Number);
      const { corrected, id } = decode(rounds, answers);
      const serialized = ticket({ seed, answers }),
        parsed = parseTicket(serialized);
      if (corrected === null) assert.equal(parsed, null);
      else {
        assert.deepEqual(parsed, { seed, answers });
        assert.equal(encode(rounds, id).filter((a, i) => answers[i] !== a).length, 1);
      }
      assert.equal(parseTicket(serialized + "1"), null);
      const broken = serialized.slice(0, 4) + (serialized[4] === "0" ? "1" : "0") + serialized.slice(5);
      assert.equal(parseTicket(broken), null);
    }
  }
  for (const bad of ["", "lie-%%", "lie-a-bc", "lie-00000000000000-11", "lie-1-1-", "lie-zzzzzzzz-zz"])
    assert.equal(parseTicket(bad), null);
});
test("Each of 10,000 daily/free puzzles has exactly one triplet and one missing round", () => {
  for (let seed = 0; seed < 10000; seed++) {
    const source = duelCase(seed),
      { id, lie, clues } = source;
    const count = Array(9).fill(0);
    for (const row of clues) {
      assert.equal(new Set(row).size, 3);
      row.forEach((n) => count[n]++);
    }
    assert.deepEqual(
      count.flatMap((n, i) => (n === 3 ? [i] : [])),
      [id],
    );
    assert.equal(
      clues.findIndex((grid) => !grid.includes(id)),
      lie,
    );
    if (seed % 100 === 0) assert.deepEqual(duelCase(seed), source);
  }
});
