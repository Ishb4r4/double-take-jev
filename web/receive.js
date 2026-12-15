import { listen, readWav } from "../src/listen.mjs";
import { readScore } from "../src/print.mjs";
import { rate, loopSeconds } from "../src/music.mjs";

export const formats =
  "audio/*,video/mp4,video/webm,image/png,image/gif,image/jpeg,image/webp,.wav,.mp3,.m4a";
async function score(file, moving) {
  const url = URL.createObjectURL(file);
  const media = moving ? document.createElement("video") : new Image();
  let clock;
  try {
    if (moving) {
      // WebKit may paint a detached video as a fully transparent frame.
      // Mount the muted decoder only until the first loaded frame.
      media.muted = true;
      media.playsInline = true;
      media.preload = "auto";
      media.setAttribute("aria-hidden", "true");
      media.style.cssText =
        "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none";
      document.body.append(media);
      await new Promise((resolve, reject) => {
        clock = setTimeout(() => reject(Error("format")), 6500);
        media.onloadeddata = resolve;
        media.onerror = () => reject(Error("format"));
        media.src = url;
      });
      if (!Number.isFinite(media.duration) || media.duration > 60) throw Error("size");
    } else {
      media.src = url;
      await media.decode();
    }
    const w = moving ? media.videoWidth : media.naturalWidth,
      h = moving ? media.videoHeight : media.naturalHeight;
    if (w < 240 || w * h > 16_000_000 || Math.abs(w / h - 0.8) > 0.009) throw Error("dimensions");
    const canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 675;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let pixels;
    const sample = () => {
      ctx.drawImage(media, 0, 0, 540, 675);
      pixels = ctx.getImageData(0, 0, 540, 675).data;
      return readScore(pixels, 540, 675);
    };
    let tracks;
    try {
      tracks = sample();
    } catch (e) {
      if (!moving || media.duration < 4) throw e;
      // The long film ends on its score. A genuinely silent copy of the
      // film can still be read by looking only at the printed finale.
      clearTimeout(clock);
      await new Promise((resolve, reject) => {
        media.onseeked = resolve;
        media.onerror = () => reject(Error("frame"));
        clock = setTimeout(() => reject(Error("timeout")), 4500);
        media.currentTime = Math.max(0, media.duration - 0.9);
      });
      tracks = sample();
    }
    tracks.forEach((v, i) => (v.start = i * loopSeconds));
    return { tracks, card: true, hz: rate, pixels };
  } finally {
    clearTimeout(clock);
    media.onerror = null;
    if (moving) {
      media.onseeked = null;
      media.onloadeddata = null;
      media.removeAttribute("src");
      media.load();
      media.remove();
    }
    URL.revokeObjectURL(url);
  }
}
export async function receive(file) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw Error("size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const is = (at, str) => Array.from(str).every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (
    is(1, "PNG") ||
    is(0, "GIF8") ||
    is(8, "WEBP") ||
    (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
  ) {
    return score(file, false);
  }
  let frame;
  try {
    frame = readWav(bytes);
  } catch {
    // Native demuxers vary across platforms. PCM16 WAV is always available.
    const Codec = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    try {
      if (!Codec) throw Error("format");
      const audio = await new Codec(1, 1, rate).decodeAudioData(bytes.slice().buffer);
      if (audio.duration > 60 || audio.numberOfChannels > 8) throw Error("size");
      const pcm = new Float32Array(audio.length);
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const x = audio.getChannelData(c);
        for (let i = 0; i < x.length; i++) pcm[i] += x[i] / audio.numberOfChannels;
      }
      frame = { pcm, hz: audio.sampleRate };
    } catch (e) {
      // A social site can wrap a silent GIF in an MP4. Read its first
      // frame using the same printed letters as a plain still image.
      if (is(4, "ftyp") && e.message !== "size") return score(file, true);
      throw e;
    }
  }
  // A completely silent AAC track may have been added during transcoding.
  // Never use a poster to overrule different, audible evidence.
  if (is(4, "ftyp") && !frame.pcm.some((v) => Math.abs(v) > 0.0001)) return score(file, true);
  return { ...frame, tracks: listen(frame.pcm, frame.hz, true) };
}
