import { listen } from "./listen.mjs";

// Keep a five-second rolling window in volatile memory. The only returned
// data is the musical transcription. Never return any microphone samples.
export function antenna(hz) {
  if (!Number.isInteger(hz) || hz < 8000 || hz > 192000) throw Error("Unsupported sample rate");
  const rolling = new Float32Array(5 * hz);
  let cursor = 0,
    count = 0,
    next = Math.round(4.15 * hz),
    stopped = false;
  function clear() {
    stopped = true;
    rolling.fill(0);
  }
  function feed(input) {
    if (stopped) return null;
    if (!(input instanceof Float32Array) || input.length > hz)
      throw Error("Feed at most one second at a time");
    const split = Math.min(input.length, rolling.length - cursor);
    rolling.set(input.subarray(0, split), cursor);
    if (split < input.length) rolling.set(input.subarray(split), 0);
    cursor = (cursor + input.length) % rolling.length;
    count += input.length;
    if (count < next) return null;
    next = count + Math.round(0.14 * hz);
    const n = Math.min(rolling.length, count);
    const window = new Float32Array(n);
    if (n < rolling.length) window.set(rolling.subarray(0, n));
    else {
      window.set(rolling.subarray(cursor));
      window.set(rolling.subarray(0, cursor), rolling.length - cursor);
    }
    try {
      const heard = listen(window, hz);
      if (heard.seed !== null) {
        clear();
        return { ...heard, start: 0 };
      }
    } catch {
      /* Incomplete phrases and room noise are normal while waiting. */
    } finally {
      window.fill(0);
    }
    return null;
  }
  return { feed, clear };
}
