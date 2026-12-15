// Audio devices can take a moment to wake. Never consume bars of the
// score while the device clock is stopped. If it stays blocked, continue
// with the same beats visually and cancel any audio that might arrive late.
export function playhead(
  player,
  source,
  offset = 0,
  notify = () => {},
  now = () => performance.now() / 1000,
) {
  const start = now();
  let lastAt = start,
    position = offset,
    state = source ? "starting" : "silent";
  let announced = false;
  function time() {
    const wall = now(),
      wait = wall - lastAt;
    if (state === "silent") return position + wait;
    const current = source.time();
    if (Number.isFinite(current) && current > position) {
      lastAt = wall;
      position = current;
      if (announced) {
        announced = false;
        notify("playing");
      }
      state = "playing";
      return position;
    }
    const starting = state === "starting";
    const pending = player.audio.activation === "pending";
    const limit = starting && pending ? 3.6 : starting ? 0.82 : 0.6;
    if (wait > limit || (player.audio.activation === "blocked" && wait > 0.25)) {
      player.mute();
      lastAt = wall;
      state = "silent";
      notify("silent");
    } else if (starting && !announced && wait > 0.42) {
      announced = true;
      notify("starting");
    }
    return position;
  }
  return time;
}
export function statusFor(tr, node) {
  let previous = "";
  return (state) => {
    if (state === "starting") {
      previous = node.textContent;
      node.textContent = tr("Ligando o som…", "Starting audio…");
    } else if (state === "silent")
      node.textContent = tr("Sem som. Acompanhe as luzes.", "No audio. Follow the lights.");
    else if (node.textContent === tr("Ligando o som…", "Starting audio…")) node.textContent = previous;
  };
}
