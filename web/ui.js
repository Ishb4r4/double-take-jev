const paths = {
  flask:
    '<path d="M9 3h6m-5 0v7L3.5 19Q2.4 21 5 21h14q2.6 0 1.5-2L14 10V3M7.3 14h9.4"/><path d="M11 17h.1m4 1h.1"/>',
  logo: '<path d="M3 12 9.5 3h6L9 12l6.5 9h-6ZM13 12l6.5-9H26l-6.5 9 6.5 9h-6.5Z" stroke="none" fill="currentColor"/>',
  sound: '<path d="M3 10v4m4-7v10m5-13v16M17 8v8m4-6v4"/>',
  mute: '<path d="M2 11v2m4-5v8m4-10v12m4-10v8m4-5v2m3-2v2"/>',
  play: '<path d="M7 5.5Q7 3.5 9 4.7L20 11.2Q21.5 12 20 12.9L9 19.5Q7 20.6 7 18.5Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  game: '<path d="M7.5 5h9c2.3 0 3.8 1.8 4.2 4l1.4 7c.6 3.4-2.6 4.4-4.5 2.1L15.4 15H8.6l-2.2 3.1c-1.9 2.3-5.1 1.3-4.5-2.1l1.4-7C3.7 6.8 5.2 5 7.5 5Z"/><path d="M6 10h4M8 8v4M15 11h.1M18 9h.1"/>',
  drag: '<path d="M2 12h20M7 7l-5 5 5 5m10-10 5 5-5 5"/>',
  external: '<path d="M5 19 19 5M6 5h13v13"/>',
  back: '<path d="m10 5-7 7 7 7m-7-7h18"/>',
  next: '<path d="m14 5 7 7-7 7M3 12h18"/>',
  redo: '<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.4" stroke-width="2.2"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  scan: '<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M3 12h18"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m3 17 4-4 4 3 5-6 5 6"/>',
  more: '<path d="m6 9 6 6 6-6"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5m-4-14-3 18"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>',
  eye: '<path d="M1.7 12S5 5.5 12 5.5 22.3 12 22.3 12 19 18.5 12 18.5 1.7 12 1.7 12Z"/><circle cx="12" cy="12" r="3.5"/>',
};
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="${name === "logo" ? "0 0 29 24" : "0 0 24 24"}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
export const btn = (id, content, style = "plain", title = "") =>
  `<button type="button" class="${style}" data-do="${id}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ""}>${content}</button>`;
export function escape(s) {
  return String(s).replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
export function download(name, value) {
  // For a small image, keep the save inside the original user gesture.
  // Some mobile browsers drop downloads from deferred canvas callbacks.
  const isCanvas = value instanceof HTMLCanvasElement;
  const url = isCanvas ? value.toDataURL("image/png") : URL.createObjectURL(value),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  if (!isCanvas) setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function soundEngine() {
  let context = null,
    enabled = false;
  function tone(freq = 392, duration = 0.18, delay = 0, level = 0.045, type = "sine", end = freq) {
    if (!enabled || !context) return;
    const o = context.createOscillator(),
      g = context.createGain(),
      at = context.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(end, at + duration);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    o.connect(g).connect(context.destination);
    o.start(at);
    o.stop(at + duration + 0.01);
  }
  function play(key) {
    if (key === "hit") {
      [196, 392, 493.88, 587.33, 783.99, 1174.66].forEach((f, i) => tone(f, 1.3, i * 0.078, 0.063));
      tone(132, 0.7, 0, 0.14, "sine", 55);
    } else if (key === "start") {
      [392, 587.33, 783.99].forEach((f, i) => tone(f, 0.5, i * 0.052, 0.042));
      tone(173, 0.35, 0, 0.15, "sine", 66);
    } else if (key === "sweep") tone(330, 0.32, 0, 0.04, "sine", 990);
    else if (typeof key === "number") {
      tone([392, 493.88, 587.33, 783.99][key], 0.45);
      tone(1120, 0.045, 0, 0.034);
    } else {
      tone(808, 0.065, 0, 0.032);
      tone(340, 0.12, 0, 0.03);
    }
  }
  return {
    play,
    get enabled() {
      return enabled;
    },
    toggle() {
      if (!context) context = new AudioContext();
      if (context.state === "suspended") context.resume();
      enabled = !enabled;
      if (enabled) play("start");
    },
  };
}
