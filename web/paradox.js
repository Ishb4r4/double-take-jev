// The player can reproduce the ambiguity. The separate receiver never
// receives these synthetic decks, any candidate coordinates or a seed.
import { zipSync } from "fflate";
import { twins } from "../src/twins.mjs";
import { mosaicPCM, muteBeats } from "../src/mosaic.mjs";
import { rate, waveFile } from "../src/music.mjs";
import { labels } from "../src/code.mjs";
import { pictureNames } from "./match.js";
import { paintCrop } from "./lens.js";

const number = (id) => String(id + 1).padStart(2, "0");
const spell = (voice) => voice.word.map((v) => labels[v]).join("");
const same = (a, b) => {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
    y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
};

// Plot peak levels in 144 bins. The two bars each take 64 bins. The
// first and last half-beats carry the pickup and closing drums.
function plot(canvas, pcm, keep, cut) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const segment = pcm.length / 144;
  for (let i = 0; i < 144; i++) {
    let peak = 0;
    const pos = (Math.floor(i / 16 - 0.5) + 4) % 4;
    const head = i < 8 || i >= 136;
    for (let j = i * segment; j < (i + 1) * segment; j++) peak = Math.max(peak, Math.abs(pcm[j]));
    const h = Math.max(2, Math.sqrt(peak) * 48);
    ctx.fillStyle = head ? "#cabeda" : pos === keep ? "#dcff81" : cut ? "#685865" : "#ff62ac";
    ctx.fillRect(i * 5 + 1, 48 - h, 3.6, 2 * h);
  }
}
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export async function paradox(panel, s, { keep }) {
  const { tr, report, audio, icon } = s;
  const dialog = panel.closest("dialog");
  const q = (selector) => panel.querySelector(selector);
  const showing = () => dialog.open && panel.isConnected;
  const title = `<div class="eyebrow"><i class="pulse"></i>Double Take / 9 → 1</div>
    <h2 id="dialog-title">${tr("Nove músicas. <em>Um WAV.</em>", "Nine songs. <em>One WAV.</em>")}</h2>`;
  panel.innerHTML = title + `<p role="status">${tr("Comparando os arquivos…", "Comparing the files…")}</p>`;
  const mask = 15 ^ (1 << keep);
  let tracks, recorded;
  try {
    await s.photo.decode();
    tracks = twins(report.seed, report.result.word, keep);
    recorded = tracks.find((v) => !v.group && v.id === report.result.id);
    if (
      !recorded ||
      !s.live ||
      report.result.corrected !== null ||
      recorded.word.some((n, i) => report.reading.rows[i] !== n)
    )
      throw Error("Requires the original run");
    // Yield during synthesis. Compare Float32 bytes before quantization,
    // then compare every byte including the WAV header independently.
    for (const [i, v] of tracks.entries()) {
      if (i % 3 === 0) await nextFrame();
      if (!showing()) return;
      v.full = mosaicPCM(v.word, v.seed);
      if (tracks.slice(0, i).some((old) => same(old.full, v.full))) throw Error("Duplicate source");
      v.cut = muteBeats(v.full, rate, mask);
      v.wav = waveFile(v.cut);
      if (i && (!same(v.cut, tracks[0].cut) || !same(v.wav, tracks[0].wav))) throw Error("Mismatch");
    }
  } catch {
    if (showing())
      q("p").textContent = tr(
        "Não consegui confirmar que os nove cortes são idênticos.",
        "I couldn’t verify that all nine cuts match.",
      );
    return;
  }

  const n = keep + 1;
  const { names } = pictureNames(report, tr);
  const source = (v) => (v === recorded ? "Jev" : tr("Simulação", "Simulation"));
  const code = (v) => v.word.map((x, j) => (j === keep ? `<b>${labels[x]}</b>` : labels[x])).join("");
  const caption = (v) => `${number(v.id)} · ${spell(v)} · ${source(v)}`;
  const option = (v) => `<button type="button" class="px-tile" data-px-track="${v.id}"
    aria-label="${s.escape(caption(v) + " · " + names[v.id])}" aria-keyshortcuts="${v.id + 1}">
      <canvas aria-hidden="true"></canvas><span aria-hidden="true">${code(v)}</span>
      <i aria-hidden="true">${number(v.id)}</i>
    </button>`;
  const namesOf = [tr("Inteira", "Full song"), tr("Só o tempo ", "Only beat ") + n];
  const playLabel = (i) =>
    icon("play") +
    (i
      ? "<span>" + tr("Só o", "Only") + "</span> <span>" + tr("tempo ", "beat ") + n + "</span>"
      : namesOf[0]);
  const transport = (name, i) => `<div class="px-player">
      <div class="px-wave" aria-hidden="true"><canvas width="720" height="96"></canvas><i hidden></i></div>
      <div class="px-controls">
        <button type="button" data-px-play="${i}" aria-pressed="false" aria-label="${name}" ${audio.available ? "" : "disabled"}>${playLabel(i)}</button>
        <button type="button" data-px-save="${i}" aria-label="${tr("Baixar WAV", "Save WAV") + " · " + name}">${icon("save")}<span>WAV</span></button>
      </div>
    </div>`;
  const bytes = recorded.wav.length.toLocaleString(tr("pt-BR", "en-US"));
  panel.innerHTML =
    title +
    `<p class="px-lead">${tr("Escolha um símbolo. Ouça antes e depois de apagar três tempos.", "Pick a symbol. Listen before and after muting three beats.")}</p>
    <div class="px-demo">
      <div class="px-grid">
        ${[0, 1, 2]
          .map(
            (k) =>
              `<div role="group" aria-label="${tr("Baralho ", "Deck ") + (k + 1)}">${tracks
                .filter((v) => v.group === k)
                .map(option)
                .join("")}</div>`,
          )
          .join("")}
      </div>
      <div class="px-mix">
        <strong class="px-choice" aria-live="polite"></strong>
        ${namesOf.map(transport).join("")}
      </div>
    </div>
    <div class="px-check" role="status">${icon("check")}<strong>${tr("9 WAVs idênticos", "9 identical WAVs")}</strong><span>${bytes}${tr(" bytes cada", " bytes each")}</span></div>
    <p class="px-source">${tr("Só " + spell(recorded) + " veio do Jev. As outras oito são simulações. Os WAVs são gerados aqui, sem o AAC do filme.", "Only " + spell(recorded) + " came from Jev. The other eight are simulations. We generate these WAVs here, independently of the film’s AAC.")}</p>
    ${audio.available ? "" : "<p>" + tr("Áudio indisponível. Baixe os WAVs para ouvir.", "Audio unavailable. Save the WAVs to listen.") + "</p>"}
    <details>
      <summary>${tr("Como conferir", "Check the proof")}${icon("next")}</summary>
      <p>${tr("Cada linha usa um baralho diferente. Nos três, a nota verde (" + labels[recorded.word[keep]] + ") escolhe três símbolos. Os sinos que restam são iguais. Os nove símbolos continuam possíveis.", "Each row uses a different deck. The green note (" + labels[recorded.word[keep]] + ") picks three symbols in each one. The remaining bells match. All nine symbols are possible.")}</p>
      <p>${tr("Seu aparelho comparou cada amostra e cada byte dos nove cortes. Para repetir o teste, abra as faixas inteiras da pasta before. Após a entrada de 0,24 s, cada tempo dura 0,48 s. Nas duas repetições, silencie os outros três tempos sem encurtar as faixas.", "Your device compared every sample and every byte of all nine cuts. To repeat the test, open the full tracks in the before folder. After the 0.24 s pickup, each beat lasts 0.48 s. Mute the other three beats in both repeats without shortening the audio.")}</p>
      <button type="button" class="px-pack">${icon("save")}${tr("Baixar 18 WAVs · ZIP", "Get 18 WAVs · ZIP")}</button>
    </details>`;

  const players = [...panel.querySelectorAll(".px-player")];
  const buttons = [...panel.querySelectorAll("[data-px-play]")];
  let current = recorded,
    active = -1,
    timer,
    sourceAudio;
  const tracksUI = tracks.map((v) => {
    const el = q('[data-px-track="' + v.id + '"]');
    paintCrop(el.querySelector("canvas"), s.photo, report.candidates[v.id]);
    el.onclick = () => select(v);
    return el;
  });
  function stop() {
    sourceAudio?.cancel();
    cancelAnimationFrame(timer);
    if (active < 0) return;
    const pill = buttons[active];
    pill.setAttribute("aria-pressed", "false");
    pill.innerHTML = playLabel(active);
    pill.setAttribute("aria-label", namesOf[active]);
    panel.classList.remove("px-playing");
    players[active].querySelector("i").hidden = true;
    active = -1;
    sourceAudio = null;
  }
  function play(i, offset = 0) {
    stop();
    const pcm = i ? current.cut : current.full;
    if (offset >= pcm.length / rate) return;
    try {
      if (!audio.enabled && (!audio.available || !s.listen())) throw Error();
      sourceAudio = audio.sample(pcm, rate, 0.8, 0, offset);
      if (!sourceAudio) throw Error();
    } catch {
      q(".px-choice").textContent = tr("Áudio indisponível", "Audio unavailable");
      return;
    }
    active = i;
    const b = buttons[i],
      playhead = players[i].querySelector("i");
    b.setAttribute("aria-pressed", "true");
    b.innerHTML = icon("pause") + tr("Parar", "Stop");
    b.setAttribute("aria-label", tr("Parar", "Stop") + " · " + namesOf[i]);
    panel.classList.add("px-playing");
    playhead.hidden = s.reduced;
    const start = performance.now();
    function advance() {
      if (!showing()) return stop();
      const t = sourceAudio.time(),
        elapsed = (performance.now() - start) / 1000 + offset;
      if (t >= pcm.length / rate || elapsed > 5 || elapsed - t > 0.42) return stop();
      if (!s.reduced) playhead.style.left = (100 * t * rate) / pcm.length + "%";
      timer = requestAnimationFrame(advance);
    }
    advance();
  }
  function select(track) {
    current = track;
    tracksUI.forEach((el, i) => el.setAttribute("aria-pressed", String(tracks[i] === track)));
    q(".px-choice").textContent = caption(track);
    plot(players[0].querySelector("canvas"), track.full, keep, false);
    plot(players[1].querySelector("canvas"), track.cut, keep, true);
    if (active === 0) play(0, Math.max(0, sourceAudio.time()));
  }
  select(recorded);
  const name = (v, cut) =>
    "double-take-" + number(v.id) + "-" + spell(v) + (cut ? "-beat-" + n : "-full") + ".wav";
  buttons.forEach((b, i) => {
    b.onclick = () => (active === i ? stop() : play(i));
    q('[data-px-save="' + i + '"]').onclick = () =>
      s.download(
        name(current, i),
        new Blob([i ? current.wav : waveFile(current.full)], { type: "audio/wav" }),
      );
  });
  q(".px-pack").onclick = () => {
    const files = {};
    for (const v of tracks) {
      files["before/" + name(v, false)] = waveFile(v.full);
      files["after/" + name(v, true)] = v.wav;
    }
    s.download(
      "double-take-9-to-1-" + n + ".zip",
      new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }),
    );
  };
  const hidden = () => {
    if (document.hidden) stop();
  };
  const shortcut = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || !/^\d$/.test(e.key)) return;
    const el = q('[data-px-track="' + (Number(e.key) - 1) + '"]');
    if (el) {
      e.preventDefault();
      el.focus();
      el.click();
    }
  };
  document.addEventListener("visibilitychange", hidden);
  dialog.addEventListener("keydown", shortcut);
  dialog.addEventListener(
    "close",
    () => {
      stop();
      document.removeEventListener("visibilitychange", hidden);
      dialog.removeEventListener("keydown", shortcut);
      panel.replaceChildren();
    },
    { once: true },
  );
}
