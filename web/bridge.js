import { receiver } from "../src/trace.mjs";

// This link transports pixels and sample bytes only. All scoring, drawing,
// language choices and saved evidence live outside the receiving worker.
export async function pixelsOf(photo, redOnly = false) {
  await photo.decode();
  const image = document.createElement("canvas");
  const width = (image.width = photo.naturalWidth);
  const height = (image.height = photo.naturalHeight);
  const c = image.getContext("2d", { willReadFrequently: true });
  c.drawImage(photo, 0, 0);
  const rgba = c.getImageData(0, 0, width, height).data;
  if (!redOnly) return { rgba, width, height };
  const red = new Uint8Array(width * height);
  for (let i = 0; i < red.length; i++) red[i] = rgba[4 * i];
  return { red, width, height };
}

export function bridge(photo) {
  let worker,
    url,
    local,
    stopped = false,
    init,
    mark,
    revision = 0;
  const queue = [];
  function release() {
    worker?.terminate();
    worker = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  function fail(e) {
    e?.preventDefault?.();
    release();
    while (queue.length) queue.shift().reject(Error("Worker unavailable"));
  }
  function send(data) {
    if (stopped) throw Error("Closed");
    if (local) return local(data);
    if (!worker) throw Error("No worker");
    return new Promise((resolve, reject) => {
      queue.push({ resolve, reject });
      try {
        worker.postMessage(data);
      } catch {
        fail();
      }
    });
  }
  async function start() {
    const image = await pixelsOf(photo, true);
    if (stopped) throw Error("Closed");
    try {
      url = URL.createObjectURL(new Blob([__DT_TRACE_WORKER__], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = ({ data }) => {
        const next = queue.shift();
        if (!next) return;
        if (data.error) next.reject(Error(data.error));
        else next.resolve(data.value);
      };
      worker.onerror = worker.onmessageerror = fail;
      return await send({ image });
    } catch (err) {
      release();
      if (stopped) throw err;
      // Local files in a restrictive browser use exactly the same receiver.
      local = receiver();
      return send({ image });
    }
  }
  const ready = () => (init ??= start());
  return {
    ready,
    async read(wav) {
      const id = ++revision;
      await ready();
      if (id !== revision) return null;
      const view = await send({ wav });
      if (id !== revision) return null;
      return {
        ...view,
        async verify() {
          if (!view.suggested || stopped || id !== revision) return null;
          if (!mark) {
            const ref = new Image();
            ref.src = document.querySelector("link[rel=icon]").href;
            mark = pixelsOf(ref);
          }
          const pixels = await mark;
          if (id !== revision) return null;
          const confirmed = await send({ mark: pixels });
          return id === revision ? confirmed : null;
        },
      };
    },
    close() {
      stopped = true;
      revision++;
      fail();
      local = mark = null;
    },
  };
}
