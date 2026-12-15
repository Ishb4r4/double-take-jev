const paths = {
  mic: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-3 0h6"/>',
  disc: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="3.5"/><path d="M5.5 12A6.5 6.5 0 0 1 12 5.5M18.5 12a6.5 6.5 0 0 1-6.5 6.5"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  note: '<path d="M8 17V6l12-3v11M8 10l12-3"/><ellipse cx="5" cy="17" rx="3" ry="2.7"/><ellipse cx="17" cy="14" rx="3" ry="2.7"/>',
  share:
    '<path d="m9 5 3-3 3 3M12 2v13M7 9H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1h-2"/>',
  undo: '<path d="M9 6 3 12l6 6m-6-6h12a5 5 0 0 1 5 5v2"/>',
  vinyl: '<path d="M3 10v4m4-8v12m5-15v18m5-13v8m4-6v4" stroke-width="2.2"/>',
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
    pendingResume = null,
    enabled = false,
    mutedByPlayer = false;
  const playing = new Set();
  function connect() {
    if (!context) context = new AudioContext();
    if (context.state === "suspended" || context.state === "interrupted") {
      // Retry on a new user gesture. An earlier permission request may
      // settle late and must not clear the current device startup.
      const request = context.resume();
      pendingResume = request;
      const settled = () => {
        if (pendingResume === request) pendingResume = null;
      };
      request.then(settled, settled);
    }
  }
  function stop() {
    for (const cancel of playing) cancel();
  }
  function sample(track, hz, amplitude = 0.84, delay = 0, offset = 0, epoch) {
    if (!enabled || !context) return null;
    const src = context.createBufferSource(),
      g = context.createGain(),
      b = context.createBuffer(1, track.length, hz);
    b.copyToChannel(track, 0);
    src.buffer = b;
    const now = context.currentTime;
    const start = (epoch ?? now) + delay;
    if (offset > 0) {
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(amplitude, start + 0.018);
    } else g.gain.value = amplitude;
    src.connect(g).connect(context.destination);
    const cancel = () => {
      if (!playing.delete(cancel)) return;
      const t = context.currentTime;
      if (t < start) {
        src.stop(t);
        return;
      }
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.018);
      src.stop(t + 0.02);
    };
    src.onended = () => playing.delete(cancel);
    src.start(start, offset);
    playing.add(cancel);
    // Schedule live percussion against this exact audio origin, even
    // when an input lands halfway through the second phrase. No JS timers.
    function layer(clip, at, gain) {
      if (!playing.has(cancel) || start + at - offset <= context.currentTime + 0.012) return null;
      return sample(clip, hz, amplitude * gain, at, 0, start - offset);
    }
    return { cancel, time: () => context.currentTime - start + offset, layer };
  }
  // Schedule successive stereo pairs on the same audio clock. Both sides
  // of a correction share a start time and the album stays unmodified.
  function takes(pair, hz, offset = 0, lastStart = offset) {
    if (!enabled || !context) return null;
    const ctx = context,
      master = ctx.createGain(),
      nodes = new Set();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const groups = pair.map((_, i) => {
      const g = ctx.createGain();
      g.gain.value = 1 - i;
      g.connect(master);
      return g;
    });
    let origin;
    const delay = Math.min(0.19, Math.max(0, ctx.outputLatency || 0));
    const cancel = () => {
      if (!playing.delete(cancel)) return;
      const t = ctx.currentTime;
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.016);
      for (const node of nodes) node.stop(t + 0.02);
      if (!nodes.size || ctx.state !== "running") master.disconnect();
    };
    function append(parts, at) {
      if (!playing.has(cancel) || parts.length !== groups.length) return false;
      try {
        // A resampler needs the following sample at a record boundary.
        // Every movement starts at zero. Supply that guard sample without
        // extending the scheduled duration or altering the final tail.
        const guard = at < lastStart ? 1 : 0;
        const voices = parts.map((channels, n) => {
          const node = ctx.createBufferSource();
          // Each pair belongs to one show. Retain only its reusable audio
          // buffers for resuming, not a second copy of every PCM channel.
          if (Array.isArray(channels)) {
            const buffer = ctx.createBuffer(2, channels[0].length + guard, hz);
            channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
            parts[n] = buffer;
          }
          node.buffer = parts[n];
          return node;
        });
        origin ??= ctx.currentTime + 0.045 - offset;
        const start = origin + at;
        if (start <= ctx.currentTime) return false;
        voices.forEach((node, i) => {
          node.connect(groups[i]);
          node.onended = () => {
            nodes.delete(node);
            node.disconnect();
            if (!nodes.size) {
              playing.delete(cancel);
              master.disconnect();
            }
          };
          if (guard) node.start(start, 0, (node.buffer.length - guard) / hz);
          else node.start(start);
          nodes.add(node);
        });
        return true;
      } catch {
        cancel();
        return false;
      }
    }
    playing.add(cancel);
    if (!append(pair, offset)) {
      cancel();
      return null;
    }
    return {
      cancel,
      append,
      time: () => ctx.currentTime - origin - delay,
      fix(until) {
        if (!playing.has(cancel)) return;
        const t = ctx.currentTime,
          end = origin + until;
        if (end <= t + 0.038 || groups.length !== 2) return;
        groups.forEach((g, i) => {
          g.gain.setValueAtTime(1 - i, t);
          g.gain.linearRampToValueAtTime(i, t + 0.011);
          g.gain.setValueAtTime(i, end - 0.02);
          g.gain.linearRampToValueAtTime(1 - i, end);
        });
      },
    };
  }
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
    const cancel = () => {
      playing.delete(cancel);
      o.stop();
    };
    playing.add(cancel);
    o.onended = () => playing.delete(cancel);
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
    sample,
    takes,
    stop,
    enable() {
      connect();
      enabled = true;
      mutedByPlayer = false;
    },
    get userMuted() {
      return mutedByPlayer;
    },
    get activation() {
      if (!context) return "off";
      if (context.state === "running") return "running";
      return pendingResume ? "pending" : "blocked";
    },
    get available() {
      return typeof AudioContext !== "undefined";
    },
    get enabled() {
      return enabled;
    },
    toggle() {
      connect();
      enabled = !enabled;
      mutedByPlayer = !enabled;
      if (enabled) play("start");
      else stop();
    },
  };
}
