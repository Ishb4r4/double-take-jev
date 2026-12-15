import { test } from "node:test";
import assert from "node:assert/strict";
import { playhead, statusFor } from "../web/playhead.js";
function scene(activation = "running", offset = 0) {
  const events = [];
  let wall = 0,
    device = offset;
  const player = {
    audio: { activation },
    mute() {
      events.push("mute");
    },
  };
  const source = { time: () => device };
  const time = playhead(
    player,
    source,
    offset,
    (e) => events.push(e),
    () => wall,
  );
  return {
    events,
    audio: player.audio,
    at(w, t = offset) {
      wall = w;
      device = t;
      return time();
    },
  };
}
test("Pending audio holds the introduction until the device really starts", () => {
  const x = scene("pending");
  assert.equal(x.at(0, -0.02), 0);
  assert.equal(x.at(1.42), 0);
  assert.equal(x.at(2.8), 0);
  assert.deepEqual(x.events, ["starting"]);
  x.audio.activation = "running";
  assert.equal(x.at(3.1, 0.012), 0.012);
  assert.equal(x.at(3.89, 0.8), 0.8);
  assert.deepEqual(x.events, ["starting", "playing"]);
});
test("Blocked, stalled and interrupted outputs get one monotonic visual fallback", () => {
  for (const [activation, limit] of [
    ["pending", 3.6],
    ["running", 0.82],
    ["blocked", 0.25],
  ]) {
    const x = scene(activation, 1);
    assert.equal(x.at(limit - 0.01), 1);
    assert.equal(x.at(limit + 0.01), 1);
    assert.deepEqual(x.events.slice(-2), ["mute", "silent"]);
    assert.ok(Math.abs(x.at(limit + 0.57, 4) - 1.56) < 0.00001);
    assert.equal(x.events.filter((e) => e === "mute").length, 1);
  }
  const y = scene();
  assert.equal(y.at(0.15, 0.1), 0.1);
  assert.equal(y.at(0.19, 0.03), 0.1);
  assert.equal(y.at(0.75, NaN), 0.1);
  assert.deepEqual(y.events, []);
  assert.equal(y.at(0.76, NaN), 0.1);
  assert.equal(y.at(1.76, 2), 1.1);
  assert.deepEqual(y.events, ["mute", "silent"]);
});
test("Silent playback begins exactly at its offset and cancelling clears only its own message", () => {
  let t = 15;
  const timer = playhead(
    null,
    null,
    2,
    () => assert.fail(),
    () => t,
  );
  assert.equal(timer(), 2);
  t = 16.25;
  assert.equal(timer(), 3.25);
  for (const pt of [true, false]) {
    const node = { textContent: "OK" };
    const note = statusFor((a, b) => (pt ? a : b), node);
    note("starting");
    assert.notEqual(node.textContent, "OK");
    note("stopped");
    assert.equal(node.textContent, "OK");
    note("starting");
    node.textContent = "new";
    note("playing");
    assert.equal(node.textContent, "new");
    note("silent");
    assert.match(node.textContent, /Sem som|No audio/);
  }
});
