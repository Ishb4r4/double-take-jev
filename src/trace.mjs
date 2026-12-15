// A two-stage receiver. Only the photo and the sound cross the boundary.
// Checking with the reference is deliberately a separate operation. It
// cannot choose a winner when the signal has none or it contradicts itself.
import { locateTracks, scan, checkPixels } from "./blind.mjs";
import { deal, encode } from "./code.mjs";
import { narrow } from "./cut.mjs";
import { hearPerformance } from "./short.mjs";
import { reference } from "./optics.mjs";
import { listen, readWav } from "./listen.mjs";

// Row membership depends only on the audio. This step knows no photo,
// saved candidates or target. Use it to let a human play during loading.
export function audibleRows({ seed, word }) {
  const possible = narrow(seed, word);
  const { rounds } = deal(seed);
  return possible.map((id) => ({ id, word: encode(rounds, id), heard: word }));
}

export function locateCut(board, { seed, word }) {
  const candidates = audibleRows({ seed, word }).map((row) => {
    const { x, y, w, h } = board.icons[row.id];
    return { ...row, x, y, w, h };
  });
  return {
    ...board,
    seed,
    word,
    count: board.icons.length,
    candidates,
    suggested: candidates.length === 1 ? candidates[0] : null,
  };
}

// The short cuts have a different musical pickup. Never parse an
// unrecognized short sound as a nine-track album, or vice versa.
export function readSignal(pcm, hz) {
  if (pcm.length < 9 * hz) return { cut: hearPerformance(pcm, hz) };
  const tracks = listen(pcm, hz, true);
  if (tracks.length !== 9) throw Error("Expected nine melodies");
  return { tracks };
}

export function receiver() {
  let photo, board, found;
  return function process({ image, wav, mark }) {
    if (image) {
      photo = image;
      board = found = null;
      board = scan(image.red, image.width, image.height);
      return board.icons.length;
    }
    if (!board) throw Error("Missing photo");
    if (wav) {
      found = null;
      const { pcm, hz } = readWav(wav);
      const { cut, tracks } = readSignal(pcm, hz);
      found = cut ? locateCut(board, cut) : locateTracks(board, tracks);
      const { icons, alignment, ...snapshot } = found;
      return { ...snapshot, kind: cut ? "cut" : "album", hard: !!cut?.hard };
    }
    if (!mark || !found?.suggested) throw Error("No unique audio proposal");
    const ref = reference(mark.rgba, mark.width, mark.height);
    const hit = checkPixels(photo.red, photo.width, ref, found);
    // Never expose an alternate solution to a failed challenge.
    return Boolean(hit && hit.id === found.suggested.id);
  };
}
