import { deal, decode, labels } from "../src/code.mjs";
import { rank, components, reference, opticalRead, localRead } from "../src/optics.mjs";

// The reader has no access to the receipt, the intended outcome, the
// offset or a known answer. Its arguments are pixel data and the deal seed.
export function analyze(red, width, height, mark, seed) {
  const icons = rank(components(red, width, height));
  if (icons.length < 9) return { success: false, why: "absent", count: icons.length };
  const check = opticalRead(red, width, mark, icons);
  const deck = deal(seed);
  const { rows } = localRead(deck, icons, mark);
  const code = decode(deck.rounds, rows);
  const success = check.present && check.first === code.id;
  const why = success ? "found" : check.best < 0.63 ? "absent" : !check.present ? "duplicate" : "uncertain";
  return { success, why, rows, count: icons.length, check, hit: success ? icons[code.id] : null };
}

export function lab(root, s) {
  const { tr, icon, btn, report, photo, audio } = s;
  const { width: w, height: h } = report.input;
  const { x, y, w: iw, h: ih } = report.location;
  const modes = [tr("Mover", "Move"), tr("Apagar", "Erase"), tr("Duplicar", "Clone")];
  const results = {
    found: tr("Logo encontrado", "Found the logo"),
    absent: tr("Sem correspondência", "No match"),
    duplicate: tr("Mais de uma opção", "Ambiguous match"),
    uncertain: tr("Leituras em conflito", "Readings disagree"),
  };
  root.innerHTML = `<div class="eyebrow"><i class="pulse"></i>${tr("Processamento local", "On-device vision")}</div>
    <h2 id="dialog-title">${tr("Teste às cegas", "Blind test")}</h2>
    <p>${tr(
      "Escolha uma alteração. A cada rodada, a imagem muda de posição. O leitor recebe só os pixels e a referência. Nenhuma chamada ao Jev.",
      "Choose a change. Each run shifts the image to a new position. The reader gets only pixels and the reference. No Jev calls.",
    )}</p>
    <div class="experiments">${modes.map((name, i) => btn("case" + i, name, "case")).join("")}</div>
    <div class="sample"><canvas width="${w}" height="${h}"></canvas></div>
    <div class="lab-readout"><div class="answer" aria-live="polite"></div>${btn("rerun", icon("redo") + tr("Novo teste", "Run again"), "primary")}</div>`;
  const out = root.querySelector("canvas"),
    context = out.getContext("2d", { willReadFrequently: true });
  const answer = root.querySelector(".answer"),
    buttons = [...root.querySelectorAll(".case")];
  const retry = root.querySelector('[data-do="rerun"]');
  const refImage = new Image();
  refImage.src = document.querySelector("link[rel=icon]").href;
  const makeReference = refImage.decode().then(() => {
    const surface = document.createElement("canvas");
    surface.width = refImage.width;
    surface.height = refImage.height;
    const pen = surface.getContext("2d");
    pen.drawImage(refImage, 0, 0);
    return reference(
      pen.getImageData(0, 0, surface.width, surface.height).data,
      surface.width,
      surface.height,
    );
  });
  let mode = 0,
    busy = false,
    lastX = x,
    lastY = y;
  const rand = (n) => Math.floor(Math.random() * n);
  function scene() {
    // This producer, and only this producer, knows where the source crop is.
    // Keep the test crop away from the wrap seam and away from its last spot.
    let X, Y;
    do {
      const margin = Math.min(60, Math.floor(Math.min(w - iw, h - ih) / 8));
      X = rand(w - 2 * margin - iw) + margin;
      Y = rand(h - 2 * margin - ih) + margin;
    } while (Math.hypot((X - lastX) / w, (Y - lastY) / h) < 0.23);
    lastX = X;
    lastY = Y;
    const dx = (X - x + w) % w,
      dy = (Y - y + h) % h;
    for (const u of [dx, dx - w]) for (const v of [dy, dy - h]) context.drawImage(photo, u, v);
    context.fillStyle = "#000";
    if (mode === 1) context.fillRect(X - 1, Y - 1, iw + 2, ih + 2);
    if (mode === 2) {
      const x2 = (X + Math.floor(w / 2)) % w,
        y2 = (Y + Math.floor(h / 2)) % h;
      const left = Math.min(w - iw - 18, Math.max(18, x2)),
        top = Math.min(h - ih - 18, Math.max(18, y2));
      context.fillRect(left - 6, top - 6, iw + 12, ih + 12);
      context.drawImage(photo, x, y, iw, ih, left, top, iw, ih);
    }
  }
  async function run(next = mode) {
    if (busy) return;
    mode = next;
    busy = true;
    buttons.forEach((b, i) => {
      b.disabled = true;
      b.setAttribute("aria-pressed", String(i === mode));
    });
    retry.disabled = true;
    try {
      scene();
      answer.textContent = tr("Analisando…", "Analyzing…");
      const mark = await makeReference;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!root.isConnected) return;
      const start = performance.now();
      const rgba = context.getImageData(0, 0, w, h).data;
      const red = new Uint8Array(w * h);
      for (let i = 0; i < red.length; i++) red[i] = rgba[4 * i];
      const res = analyze(red, w, h, mark, crypto.getRandomValues(new Uint32Array(1))[0]);
      const ms = Math.round(performance.now() - start);
      if (res.hit) {
        const { x, y, w, h } = res.hit;
        context.beginPath();
        context.arc(x + w / 2, y + h / 2, 47, 0, Math.PI * 2);
        context.lineWidth = 16;
        context.strokeStyle = "#060609";
        context.stroke();
        context.lineWidth = 8;
        context.strokeStyle = "#e0ff84";
        context.stroke();
        audio.play("hit");
      } else audio.play(0);
      const summary = res.hit
        ? "X " + res.hit.x + " · Y " + res.hit.y + " · " + res.rows.map((v) => labels[v]).join("")
        : tr("Resultado recusado", "Result rejected");
      answer.innerHTML = `<strong class="${res.success ? "yes" : "no"}">${results[res.why]}</strong><span>${summary} · ${ms} ms</span>`;
    } catch {
      answer.textContent = tr("Não foi possível ler esta imagem.", "Unable to read this image.");
    } finally {
      busy = false;
      retry.disabled = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  buttons.forEach((b, i) => (b.onclick = () => run(i)));
  retry.onclick = () => run();
  run();
}
