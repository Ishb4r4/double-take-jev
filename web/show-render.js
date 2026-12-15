import { movement, size } from "../src/flight.mjs";
import { waveFile } from "../src/music.mjs";

// Start on the requested downbeat. Every other record is rendered on the
// same score, including preceding records needed for a complete WAV on resume.
export function* renderRecords({ program, seed, bass, mode, from }) {
  const mix = new Float32Array(program.length * size);
  for (let step = 0; step < program.length; step++) {
    const index = (from + step) % program.length;
    const { raw, word } = program[index];
    const [left, right] = movement(raw, seed, bass, index);
    const offset = index * size;
    for (let j = 0; j < size; j++) mix[offset + j] = (left[j] + right[j]) * 0.5;
    const parts = mode === "export" ? [] : [[left, right]];
    if (mode === "play") parts.push(movement(word, seed, bass, index));
    yield { index, parts };
  }
  yield { wav: waveFile(mix) };
}

// The offline player embeds the same oscillator code as the website. On a
// browser that blocks Blob workers, render one record per turn and wait for
// the full score before starting the clock so synthesis cannot mask a cue.
export function prepareShow(job, receive, failed) {
  let worker,
    url,
    pending,
    closed = false,
    streamed = false;
  function dispose() {
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  function stop() {
    closed = true;
    clearTimeout(pending);
    dispose();
  }
  function fallback(event) {
    event?.preventDefault?.();
    if (closed) return;
    dispose();
    if (streamed) {
      stop();
      failed();
      return;
    }
    const iterator = renderRecords(job);
    function step() {
      if (closed) return;
      let frame;
      try {
        frame = iterator.next().value;
      } catch {
        stop();
        failed();
        return;
      }
      if (frame.wav) stop();
      receive(frame, false);
      if (!closed) pending = setTimeout(step, 0);
    }
    pending = setTimeout(step, 0);
  }
  try {
    if (typeof __DT_SHOW_WORKER__ === "string" && typeof Worker === "function") {
      url = URL.createObjectURL(new Blob([__DT_SHOW_WORKER__], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onerror = worker.onmessageerror = fallback;
      worker.onmessage = ({ data }) => {
        if (closed) return;
        streamed = true;
        if (data.wav) stop();
        receive(data, true);
      };
      worker.postMessage(job);
    } else fallback();
  } catch {
    fallback();
  }
  return stop;
}
