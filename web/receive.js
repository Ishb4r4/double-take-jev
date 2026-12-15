import { listen, readWav } from "../src/listen.mjs";
import { hearSuite, suiteSeconds } from "../src/suite.mjs";
import { cutPCM } from "../src/cut.mjs";
import { mosaicPCM } from "../src/mosaic.mjs";
import { hearPerformance, isEncore } from "../src/short.mjs";
import { pickupLevel, videoShifts } from "../src/pickup.mjs";
import { beatCut, hearBeat } from "../src/beat.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { broadcastSize, readSleeve } from "../src/banner.mjs";
import { readCutScore } from "../src/print-cut.mjs";
import { readScore } from "../src/print.mjs";
import { rate, loopSeconds } from "../src/music.mjs";

// A native MP4 decoder may remove the first AAC frame twice. Only
// restore the clock when the known, note-free pickup confirms that exact
// offset. Never fill in any missing melody, or pad a truncated ending.
export function mp4SuiteClock(pcm, hz) {
  const length = Math.round(suiteSeconds * hz),
    missing = length - pcm.length;
  if (hz !== rate || missing < 2 || missing > videoShifts.at(-1)) return pcm;
  const cues = [cutPCM([null, null, null, null], 0), mosaicPCM([0, 0, 0, 0], 0)];
  for (const cue of cues)
    for (const shift of videoShifts) {
      if (missing > shift) continue;
      const peak = pickupLevel(pcm, cue, shift);
      if (!peak) continue;
      for (let i = length - shift; i < pcm.length; i++) if (!(Math.abs(pcm[i]) < 0.05 * peak)) return pcm;
      const aligned = new Float32Array(length);
      aligned.set(pcm.subarray(0, length - shift), shift);
      return aligned;
    }
  return pcm;
}

export const formats =
  "audio/*,video/mp4,video/webm,image/png,image/gif,image/jpeg,image/webp,.wav,.mp3,.m4a";
async function score(file, moving, cuts = false) {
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
    const wide = cuts && !moving && broadcastSize(w, h);
    if (w < 240 || w * h > 16_000_000 || (!wide && Math.abs(w / h - 0.8) > 0.009)) throw Error("dimensions");
    const canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 675;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let pixels;
    const sample = () => {
      if (wide) readSleeve(ctx, media, w, h);
      else ctx.drawImage(media, 0, 0, 540, 675);
      pixels = ctx.getImageData(0, 0, 540, 675).data;
      if (cuts) {
        let cut;
        try {
          cut = readCutScore(pixels, 540, 675);
        } catch (e) {
          if (e.code === "CONFLICT") throw e;
        }
        if (cut) {
          const rhythm = readBeat(pixels, 540, 675);
          return { cut, rhythm, printed: true, pcm: beatCut(cut.word, cut.seed, rhythm), hz: rate };
        }
      }
      if (wide) throw Error("No playable cover");
      return readScore(pixels, 540, 675);
    };
    let tracks;
    try {
      tracks = sample();
    } catch (e) {
      if (!moving || media.duration < 4 || e.code === "CONFLICT") throw e;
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
    if (tracks?.printed) return tracks;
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
export async function receive(file, { cuts = false } = {}) {
  if (!file.size || file.size > 20 * 1024 * 1024) throw Error("size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const is = (at, str) => Array.from(str).every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (
    is(1, "PNG") ||
    is(0, "GIF8") ||
    is(8, "WEBP") ||
    (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
  ) {
    return score(file, false, cuts);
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
      let quiet = true;
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const x = audio.getChannelData(c);
        for (let i = 0; i < x.length; i++) {
          if (!(Math.abs(x[i]) <= 0.0001)) quiet = false;
          pcm[i] += x[i] / audio.numberOfChannels;
        }
      }
      frame = { pcm, hz: audio.sampleRate, quiet };
    } catch (e) {
      // A social site can wrap a silent GIF in an MP4. Read its first
      // frame using the same printed letters as a plain still image.
      if (is(4, "ftyp") && e.message !== "size")
        return { ...(await score(file, true, cuts)), pictureOnly: true };
      throw e;
    }
  }
  // A completely silent AAC track may have been added during transcoding.
  // Never use a poster to overrule different, audible evidence.
  if (is(4, "ftyp") && frame.quiet) return score(file, true, cuts);
  if (cuts && is(4, "ftyp")) frame.pcm = mp4SuiteClock(frame.pcm, frame.hz);
  const duration = frame.pcm.length / frame.hz;
  if (cuts && duration >= suiteSeconds - 0.01 && duration <= suiteSeconds + 0.5)
    return { ...frame, suite: hearSuite(frame.pcm, frame.hz) };
  if (cuts && duration <= 9) {
    try {
      const cut = hearPerformance(frame.pcm, frame.hz);
      if (cut.parts) return { ...frame, cut, parts: cut.parts, rhythm: cut.rhythm };
      return { ...frame, cut, rhythm: cut.hard ? null : hearBeat(frame.pcm, frame.hz) };
    } catch (e) {
      if (isEncore(frame.pcm, frame.hz)) throw Error("encore");
      if (e.message === "Too few intact beats") throw e;
      // An original single starts with the earlier pickup.
    }
  }
  return { ...frame, tracks: listen(frame.pcm, frame.hz, true) };
}
