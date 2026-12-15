// Compare the first scene's actual pixels to the twelve archived strips.
// The plate layout, film timestamp and badge centers are layout constants.
// Neither the saved deck, its answer nor original photo coordinates enter matchSolo().
import { archiveFor } from "./archive.js";
import { receive } from "./receive.js";
import { suiteStart } from "../src/suite.mjs";
import { hearMosaic, mosaicPCM } from "../src/mosaic.mjs";
import { rate, beat, pickup, loopSeconds } from "../src/music.mjs";
import { playhead } from "./playhead.js";
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const abc = "ABC",
  at = 3.6;
function canvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
const center = (i) => [282 + (i % 3) * 258, 361 + Math.floor(i / 3) * 165];
function tile(g, img, x, y, d) {
  g.drawImage(img, x - d / 2, y - d / 2, d, d, 0, 0, 36, 36);
  const pixels = g.getImageData(0, 0, 36, 36).data;
  const a = Float32Array.from({ length: 36 * 36 }, (_, i) => pixels[4 * i]);
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  const norm = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0));
  if (!(norm > 250)) throw Error("Blank tile");
  return a.map((v) => (v - mean) / norm);
}
const corr = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export function matchSolo(frame, strips) {
  const g = canvas(36).getContext("2d", { willReadFrequently: true });
  const badges = list(9, (i) => tile(g, frame, ...center(i), 78));
  let min = 1,
    gap = 1;
  const cards = badges.map(() => []);
  strips.forEach((sheet, k) => {
    if (sheet.naturalWidth !== 840 || sheet.naturalHeight !== 280) throw Error("Wrong plate dimensions");
    for (let col = 0; col < 3; col++) {
      const patch = tile(g, sheet, 140 + 280 * col, 140, 208);
      const [a, b] = badges.map((v, i) => ({ i, n: corr(v, patch) })).sort((a, b) => b.n - a.n);
      min = Math.min(min, a.n);
      gap = Math.min(gap, a.n - b.n);
      const round = Math.floor(k / 3);
      if (a.n < 0.78 || a.n - b.n < 0.14 || cards[a.i][round]) throw Error("Unclear visual match");
      cards[a.i][round] = { note: k % 3, col, sheet };
    }
  });
  const codes = cards.map((card) => card.map((r) => abc[r.note]).join(""));
  if (
    codes.some(
      (x, i) =>
        x.length !== 4 ||
        codes.slice(i + 1).some((y) => list(4, (j) => x[j] !== y[j]).filter(Boolean).length !== 3),
    )
  )
    throw Error("Inconsistent strips");
  return { cards, codes, min, gap };
}
// Use a separate muted element. Seeking here never changes the editor's
// playhead. WebKit may not decode video if the element is display:none.
async function picture(panel, blob, signal) {
  const v = document.createElement("video"),
    src = URL.createObjectURL(blob);
  v.className = "so-decode";
  v.setAttribute("aria-hidden", "true");
  v.playsInline = true;
  v.muted = true;
  v.preload = "metadata";
  const frame = canvas(1080, 1350),
    g = frame.getContext("2d", { willReadFrequently: true });
  panel.append(v);
  try {
    await new Promise((resolve, reject) => {
      const abort = () => reject(Error("Video unavailable"));
      const timer = setTimeout(() => fail(), 4500);
      const cleanup = () => {
        signal.removeEventListener("abort", fail);
        clearTimeout(timer);
        v.onloadedmetadata = v.onloadeddata = v.onseeked = v.onerror = null;
      };
      const done = () => {
        cleanup();
        resolve();
      };
      const fail = () => {
        cleanup();
        abort();
      };
      signal.addEventListener("abort", fail, { once: true });
      v.onerror = fail;
      v.onloadedmetadata = () => {
        if (
          Math.abs(v.duration - 4 * loopSeconds) > 0.1 ||
          Math.abs(v.videoWidth / v.videoHeight - 0.8) > 0.01
        )
          return fail();
        // Wait for the initial preroll before seeking. On WebKit a seek
        // issued at HAVE_METADATA can resolve with frame zero still painted.
        const seek = () => {
          v.onloadeddata = null;
          v.onseeked = done;
          v.currentTime = at;
        };
        if (v.readyState >= 2) seek();
        else v.onloadeddata = seek;
      };
      v.src = src;
    });
    await new Promise((ok) => requestAnimationFrame(ok));
    for (let i = 0; i < 5; i++) {
      if (signal.aborted) throw Error("Closed");
      if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - at) < 0.075) {
        g.drawImage(v, 0, 0, 1080, 1350);
        if (g.getImageData(540, 526, 1, 1).data[3] === 255) return frame;
      }
      await new Promise((ok) => setTimeout(ok, 35));
    }
    throw Error("No decoded frame");
  } finally {
    v.removeAttribute("src");
    v.load();
    v.remove();
    URL.revokeObjectURL(src);
  }
}
async function inputs(packet) {
  const { url, plan, verified } = await archiveFor(packet);
  if (!verified) throw Error("Missing PNG hashes");
  return Promise.all(
    list(12, async (i) => {
      const p = new Image();
      p.src = url(plan.questions["row" + (1 + Math.floor(i / 3))].criteria[abc[i % 3]]);
      await p.decode();
      return p;
    }),
  );
}
const spell = (word) => word.map((v) => abc[v] ?? "-").join("");
async function prove(panel, s, { movie, pcm, hz }, signal) {
  if (
    !s.live ||
    !s.packet.cinema ||
    hz !== rate ||
    !(pcm instanceof Float32Array) ||
    pcm.length !== rate * loopSeconds
  )
    throw Error("No film");
  let blob = movie;
  if (typeof movie === "string" && movie.startsWith("blob:"))
    blob = await (await fetch(movie, { signal })).blob();
  if (!(blob instanceof Blob) || !blob.size || blob.size > 20 * 1024 ** 2 || signal.aborted)
    throw Error("No MP4");
  const strips = await inputs(s.packet);
  if (signal.aborted) throw Error("Closed");
  // Re-read the movie. The caller's sample is a consistency check, not
  // a substitute for an absent soundtrack, a poster or a simulated master.
  const [frame, file] = await Promise.all([picture(panel, blob, signal), receive(blob, { cuts: true })]);
  if (signal.aborted || file.pictureOnly || file.printed || file.hz !== rate || !file.suite?.[0]?.hard)
    throw Error("No film audio");
  const pos = suiteStart(file.pcm, rate);
  const master = file.pcm.slice(pos, pos + pcm.length);
  const { word, seed } = hearMosaic(master, rate),
    edit = hearMosaic(pcm, hz);
  const report = s.report;
  const matching = matchSolo(frame, strips);
  const record = spell(word),
    start = matching.codes.indexOf(record);
  if (
    start < 0 ||
    report.mode !== "jev" ||
    seed !== edit.seed ||
    record !== spell(edit.word) ||
    seed !== report.seed ||
    record !== list(4, (i) => report.evidence.answers["row" + (i + 1)].choice).join("")
  )
    throw Error("Audio conflict");
  return { ...matching, start, record, master, frame, seed };
}

export function solo(panel, s, tracks) {
  const { tr, audio } = s;
  const dialog = panel.closest("dialog");
  const q = (sel) => panel.querySelector(sel);
  const showing = () => panel.isConnected && dialog.open;
  const title = `<div class="eyebrow"><i class="pulse"></i>Double Take / ${tr("Filme", "Film")}</div>
      <h2 id="dialog-title">${tr("Troque o <em>solista.</em>", "Swap the <em>soloist.</em>")}</h2>`;
  let control,
    raf,
    playing = -1,
    buttons = [];
  function stop() {
    cancelAnimationFrame(raf);
    if (playing !== -1) audio.stop();
    playing = -1;
    buttons.forEach((el) => el.setAttribute("aria-pressed", "false"));
    panel.querySelectorAll(".so-live").forEach((el) => el.classList.remove("so-live"));
  }
  const hidden = () => {
    if (document.hidden) stop();
  };
  const shortcut = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !/^[1-9]$/.test(e.key)) return;
    const b = panel.querySelectorAll(".so-grid button")[Number(e.key) - 1];
    if (b) {
      e.preventDefault();
      b.focus();
      b.click();
    }
  };
  document.addEventListener("visibilitychange", hidden);
  dialog.addEventListener("keydown", shortcut);
  dialog.addEventListener(
    "close",
    () => {
      control?.abort();
      stop();
      document.removeEventListener("visibilitychange", hidden);
      dialog.removeEventListener("keydown", shortcut);
      panel.replaceChildren();
    },
    { once: true },
  );
  async function load() {
    stop();
    control?.abort();
    const local = (control = new AbortController());
    panel.innerHTML =
      title +
      '<p role="status">' +
      tr("Comparando o quadro do MP4 com 36 recortes…", "Checking the MP4 frame against 36 crops…") +
      "</p>";
    try {
      const data = await prove(panel, s, tracks, local.signal);
      if (showing() && !local.signal.aborted) render(data);
    } catch {
      if (!showing() || local.signal.aborted) return;
      local.abort();
      panel.innerHTML =
        title +
        '<p role="alert">' +
        tr(
          "Não consegui conferir o quadro, o áudio e as tiras originais. Nenhum disco foi escolhido.",
          "I couldn’t verify the film frame, audio and original strips. No record was selected.",
        ) +
        '</p><button type="button" class="primary so-retry">' +
        tr("Tentar de novo", "Try again") +
        "</button>";
      q(".so-retry").onclick = load;
    }
  }
  load();
  function render({ cards, codes, record, start, master, frame, seed }) {
    panel.innerHTML =
      title +
      `
      <p class="so-lead">${tr("Toque em outro disco do filme. Quais escolhas do Jev teriam que mudar?", "Tap another record from the film. Which of Jev’s choices would have to change?")}</p>
      <div class="so-board">
       <div><b>${tr("Filme · 3,60 s", "Film · 3.60 s")}</b><div class="so-grid" role="group" aria-label="${tr("Escolha o solista", "Pick a soloist")}"></div></div>
       <div><b>${tr("Tiras enviadas", "Strips sent to Jev")}</b><div class="so-lines"></div></div>
      </div>
      <p class="so-note" role="status"></p>
      <div class="so-tracks">
       <button type="button"><small>${s.icon("play")} ${tr("Filme", "Film")} · Jev</small><span></span></button>
       <button type="button"><small>${s.icon("play")} ${tr("Simulação", "What if?")}</small><span></span></button>
      </div>
      <div class="so-level"><button type="button"></button><small></small></div>
      <details><summary>${tr("Como sei que é o mesmo símbolo?", "How do I know it matches?")}</summary>
       <p>${tr("Comparei os pixels de nove discos do MP4 com 36 recortes nas 12 tiras salvas. Cada disco apareceu uma vez por pergunta. A moldura verde mostra onde.", "I compared nine records in the MP4 frame with 36 crops in the 12 saved strips. Each record appeared once per question. The green frame shows where.")}</p>
       <p>${tr("As quatro notas do MP4 conferem com as quatro escolhas salvas do Jev. Gere outro solo aqui, sem fazer uma nova chamada.", "The four notes in the MP4 match Jev’s four saved choices. Your new solo is made on this device without calling Jev.")}</p>
       <small>${tr("14 PNGs conferidos com o recibo", "14 PNGs checked against the receipt")} · SHA-256</small>
      </details>`;
    const choices = cards.map((card, i) => {
      const b = document.createElement("button"),
        c = canvas(164);
      b.type = "button";
      b.setAttribute("aria-label", tr("Disco ", "Record ") + (i + 1) + (i === start ? " · Jev" : ""));
      const [x, y] = center(i);
      c.getContext("2d").drawImage(frame, x - 82, y - 82, 164, 164, 0, 0, 164, 164);
      b.append(c);
      b.onclick = () => select(i);
      q(".so-grid").append(b);
      return b;
    });
    buttons = [...panel.querySelectorAll(".so-tracks button")];
    const switcher = q(".so-level button");
    const level = () => {
      switcher.hidden = !audio.available;
      switcher.textContent = audio.enabled ? tr("Desligar som", "Mute") : tr("Ligar som", "Turn sound on");
      q(".so-level small").textContent = audio.enabled ? "" : tr("Acompanhe as luzes.", "Follow the lights.");
    };
    switcher.onclick = () => {
      stop();
      audio.enabled ? s.mute() : s.listen();
      level();
    };
    level();
    let active = start;
    function listen(i) {
      if (playing === i) {
        stop();
        return;
      }
      stop();
      playing = i;
      const track = i
        ? mosaicPCM(
            cards[active].map((a) => a.note),
            seed,
          )
        : master;
      let sound;
      try {
        if (audio.available && audio.enabled) sound = audio.sample(track, rate, 0.83);
      } catch {
        s.mute();
        level();
      }
      const clock = playhead(s, sound, 0, level);
      buttons[i].setAttribute("aria-pressed", "true");
      let prev = -1;
      function tick() {
        if (!showing() || document.hidden) return stop();
        const t = clock();
        if (t >= loopSeconds) return stop();
        const n = Math.floor((t - pickup) / beat);
        if (n !== prev) {
          prev = n;
          buttons[i]
            .querySelectorAll("i")
            .forEach((c, j) => c.classList.toggle("so-live", n >= 0 && n < 8 && n % 4 === j));
          q(".so-lines")
            .querySelectorAll("div")
            .forEach((c, j) =>
              c.classList.toggle("so-live", (i === 1 || active === start) && n >= 0 && n < 8 && n % 4 === j),
            );
        }
        raf = requestAnimationFrame(tick);
      }
      tick();
    }
    buttons.forEach((el, i) => (el.onclick = () => listen(i)));
    function select(i) {
      active = i;
      stop();
      choices.forEach((el, n) => el.setAttribute("aria-pressed", String(i === n)));
      const code = codes[i],
        same = cards[i].findIndex((_, j) => code[j] === record[j]) + 1;
      q(".so-lines").replaceChildren(
        ...cards[i].map(({ note, col, sheet }, j) => {
          const row = document.createElement("div");
          row.innerHTML = "<span>" + abc[note] + "</span>";
          row.className = code[j] === record[j] ? "so-same" : "";
          row.setAttribute("role", "img");
          row.setAttribute(
            "aria-label",
            tr("Pergunta ", "Question ") +
              (j + 1) +
              " · " +
              abc[note] +
              " · " +
              tr("posição ", "position ") +
              (col + 1),
          );
          const strip = document.createElement("span");
          const img = sheet.cloneNode();
          img.alt = "";
          strip.append(img);
          strip.style.setProperty("--c", col);
          row.append(strip);
          return row;
        }),
      );
      q(".so-note").textContent =
        i === start
          ? tr("As quatro notas do filme apontam para este disco.", "All four notes in the MP4 point here.")
          : tr("Três notas mudam. A nota ", "Three notes change. Note ") +
            same +
            tr(" fica igual.", " stays.");
      buttons.forEach((el, k) => {
        const w = k ? code : record;
        el.querySelector("span").innerHTML = [...w]
          .map(
            (l, j) =>
              '<i class="' +
              (i !== start && l === record[j] && l === code[j] ? "so-same" : "") +
              '">' +
              l +
              "</i>",
          )
          .join("");
        el.setAttribute(
          "aria-label",
          (k ? tr("Tocar simulação", "Play simulation") : tr("Tocar filme", "Play film")) +
            " " +
            [...w].join(" "),
        );
        el.disabled = !!k && i === start;
      });
    }
    select(start);
  }
}
