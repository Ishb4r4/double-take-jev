import { renderRecords } from "./show-render.js";

// Transfer ownership of each stereo pair without cloning a 39-second
// album. The export is the final packet of each local render.
self.onmessage = ({ data }) => {
  for (const frame of renderRecords(data)) {
    const buffers = frame.wav ? [frame.wav.buffer] : frame.parts.flat().map((part) => part.buffer);
    self.postMessage(frame, buffers);
  }
};
