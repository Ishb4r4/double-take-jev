import { receiver } from "../src/trace.mjs";

const process = receiver();
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ value: process(data) });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
