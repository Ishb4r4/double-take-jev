// The user must press the explicit microphone button. No stream goes to
// the network, disk, DOM, or speakers. A sample window lives in memory only.
import { antenna } from "../src/air.mjs";
export const airLimit = 15;
export function canHear() {
  return Boolean(
    window.isSecureContext &&
    typeof window.AudioContext === "function" &&
    navigator.mediaDevices?.getUserMedia,
  );
}
const processorCode = `class Meter extends AudioWorkletProcessor {
  constructor(){super();this.ring=new Float32Array(2048);this.pos=0}
  process(inputs,outputs){
    const mono=inputs[0][0];
    if(mono)for(let i=0;i<mono.length;i++){
      this.ring[this.pos++]=mono[i];
      if(this.pos===this.ring.length){
        this.port.postMessage(this.ring,[this.ring.buffer]);this.pos=0;this.ring=new Float32Array(2048);
      }
    }
    return true;
  }
}
registerProcessor('dt-antenna',Meter);`;

// Abort, a lost input track and page visibility changes are terminal.
// If permission arrives after cancellation we immediately stop those tracks.
export async function hearOne({ signal, onMeter }) {
  if (!canHear()) throw Error("unsupported");
  if (signal.aborted) throw Error("cancel");
  const ctx = new AudioContext({ latencyHint: "interactive" });
  let ended = false,
    stream,
    source,
    node,
    quiet,
    timer,
    receiver,
    level = 0,
    start;
  let succeed, fail;
  const done = new Promise((resolve, reject) => {
    succeed = resolve;
    fail = reject;
  });
  function abort() {
    fail(Error("cancel"));
  }
  function hide() {
    if (document.hidden) abort();
  }
  function stop() {
    stream?.getTracks().forEach((t) => t.stop());
  }
  const finish = () => fail(Error("timeout"));
  signal.addEventListener("abort", abort, { once: true });
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("pagehide", abort, { once: true });
  const started = ctx.resume();
  function chunk(data) {
    if (ended) return;
    if (document.hidden) return abort();
    try {
      const now = performance.now(),
        elapsed = (now - start) / 1000;
      if (elapsed >= airLimit) return finish();
      let value = 0;
      for (let i = 0; i < data.length; i++) value += data[i] * data[i];
      level = Math.max(level * 0.81, Math.sqrt(value / data.length));
      const got = receiver.feed(data);
      onMeter(elapsed, level);
      if (got) succeed(got);
    } catch (e) {
      fail(e);
    }
  }
  async function begin() {
    const result = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        channelCount: 1,
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      },
    });
    stream = result;
    if (ended || signal.aborted || document.hidden) {
      stop();
      return abort();
    }
    result.getTracks().forEach((t) => t.addEventListener("ended", abort, { once: true }));
    // Start the independent stop timer as soon as capture becomes possible.
    clearTimeout(timer);
    start = performance.now();
    timer = setTimeout(finish, airLimit * 1000);
    await started;
    if (ended) return;
    receiver = antenna(ctx.sampleRate);
    source = ctx.createMediaStreamSource(stream);
    quiet = ctx.createGain();
    quiet.gain.value = 0;
    if (ctx.audioWorklet && window.AudioWorkletNode) {
      const uri = URL.createObjectURL(new Blob([processorCode], { type: "text/javascript" }));
      try {
        await ctx.audioWorklet.addModule(uri);
        if (ended) return;
        node = new AudioWorkletNode(ctx, "dt-antenna", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
          channelCountMode: "explicit",
          outputChannelCount: [1],
        });
        node.port.onmessage = (e) => chunk(e.data);
      } catch {
        /* Some offline browsers do not allow a blob worklet. */
      } finally {
        URL.revokeObjectURL(uri);
      }
    }
    if (ended) return;
    if (!node) {
      if (!ctx.createScriptProcessor) throw Error("unsupported");
      node = ctx.createScriptProcessor(2048, 1, 1);
      node.onaudioprocess = (e) => chunk(e.inputBuffer.getChannelData(0));
    }
    source.connect(node);
    node.connect(quiet);
    quiet.connect(ctx.destination);
    onMeter(0, 0);
  }
  try {
    timer = setTimeout(() => fail(Error("permission")), 30000);
    started.catch(fail);
    begin().catch(fail);
    return await done;
  } finally {
    ended = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    document.removeEventListener("visibilitychange", hide);
    window.removeEventListener("pagehide", abort);
    stop();
    receiver?.clear();
    if (node?.port) {
      node.port.onmessage = null;
      node.port.close();
    } else if (node) node.onaudioprocess = null;
    source?.disconnect();
    node?.disconnect();
    quiet?.disconnect();
    ctx.close().catch(() => {});
  }
}
