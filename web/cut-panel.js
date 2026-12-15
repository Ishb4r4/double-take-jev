import { playhead, statusFor } from "./playhead.js";
import { gifShare } from "./gif-share.js";
import { ballot } from "./cut-card.js";
import { pictureNames } from "./match.js";
import { bridge } from "./bridge.js";
import { waveFile, rate, beat, pickup } from "../src/music.mjs";
import { beatCut, beatHit, hearBeat } from "../src/beat.mjs";
import { beatSuffix } from "../src/duet.mjs";
import { readBeat } from "../src/beat-print.mjs";
import { readCutScore } from "../src/print-cut.mjs";
import { labels } from "../src/code.mjs";
import { intersection } from "./intersection.js";
export function cutPanel(panel, s, type, state) {
  const { tr, btn, icon, report } = s;
  const q = (sel) => panel.querySelector(sel);
  const tag = `<div class="eyebrow"><i class="pulse"></i>Double Take / ${tr("Dueto", "Duet")}</div>`;
  if (type === "cut-share") {
    const { url: baseUrl, lead, word, pass } = state;
    let rhythm = state.rhythm,
      url = "",
      text = "";
    panel.innerHTML =
      tag +
      `<div class="ct-ticket">
      <div class="ct-bill"><canvas role="img" width="1080" height="1350" aria-label="${tr("Convite do dueto", "Duet invitation")}"></canvas></div>
      <div class="ct-notes">
       <h2 id="dialog-title">${pass ? tr("Passe sua <em>nota.</em>", "Pass your <em>note.</em>") : tr("Passe o <em>fone.</em>", "Pass the <em>beat.</em>")}</h2>
       <p>${pass ? tr("Sua nota abre outro trio. Marque sua batida. Biti responde nas pausas.", "Your note opens a new trio. Tap a beat. Biti plays the rests.") : tr("Envie o convite. No Remix, até o GIF vira música.", "Send the invite. In Remix, even the GIF plays music.")}</p>
       ${
         pass
           ? `<div class="ct-pattern" role="group" aria-label="${tr("Ritmo de oito toques", "Eight drum steps")}">
         ${btn("clip-play", icon("play"), "ct-audition", tr("Ouvir convite", "Play invitation"))}
         <div>${Array.from({ length: 8 }, (_, i) => btn("clip-tap" + i, String(i + 1), "ct-beat", tr("Toque ", "Hit ") + (i + 1))).join("")}</div>
         ${btn("clip-remove", icon("redo"), "ct-clear", tr("Tirar a percussão", "Remove drums"))}
       </div>`
           : ""
       }
       <div class="ct-files">
        ${btn("clip-png", icon("image") + "PNG", "ct-link")}
        ${btn("clip-gif", icon("play") + "GIF", "outline")}
        ${btn("clip-wav", icon("note") + "WAV", "outline")}
       </div>
       <textarea readonly class="ct-text" rows="4" aria-label="${tr("Convite", "Invitation")}"></textarea>
       <div class="links">
        ${btn("clip-all", icon("share") + (baseUrl ? tr("Copiar convite", "Copy invite") : tr("Copiar legenda", "Copy caption")))}
        ${baseUrl ? btn("clip-url", icon("external") + tr("Link", "Link")) : ""}
        ${btn("clip-alt", tr("Texto ALT", "Alt text"))}
       </div>
       <div class="ct-feedback" role="status"></div>
      </div>
    </div>`;
    const box = q("textarea"),
      message = q(".ct-feedback"),
      canvas = q("canvas");
    const find = (id) => q('[data-do="clip-' + id + '"]');
    const reader = bridge(s.photo);
    const bird = new Image();
    bird.src = s.packet.coach;
    const dialog = panel.closest("dialog");
    function showText(value) {
      box.value = value;
      const fit = () => {
        if (!panel.isConnected) return;
        box.style.height = "auto";
        box.style.height = box.scrollHeight + 2 + "px";
      };
      // The dialog has no measurable text width until showModal() runs.
      if (dialog.open) fit();
      else requestAnimationFrame(fit);
    }
    const steps = pass ? [...q(".ct-pattern div").children] : [];
    const play = find("play");
    let animation,
      start = null,
      alt = "",
      audio,
      pcm,
      view,
      baseAlt = "";
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const active = () => dialog.open && panel.isConnected;
    const options = () => ({
      ...view,
      pt: tr(true, false),
      photo: s.photo,
      biti: bird,
      live: s.live,
      rhythm,
    });
    const gif = gifShare(s, find("gif"), canvas, message, options, active, stop);
    const pictureFailed = () => {
      gif.reset();
      if (!active()) return;
      q(".ct-bill").hidden = true;
      find("png").disabled = find("alt").disabled = true;
      message.textContent = tr(
        "Não consegui montar o cartão. O WAV está pronto.",
        "Couldn’t make this card. The WAV is ready.",
      );
    };
    const notify = statusFor(tr, message);
    function stop() {
      notify("stopped");
      cancelAnimationFrame(animation);
      if (start !== null) {
        s.audio.stop();
        play.innerHTML = icon("play");
        play.setAttribute("aria-pressed", "false");
        steps.forEach((el) => el.classList.remove("ct-current"));
        start = null;
      }
    }
    function audition() {
      if (start !== null) return stop();
      if (!s.audio.enabled && s.audio.available) s.listen();
      let sample;
      if (s.audio.enabled) {
        s.audio.stop();
        try {
          sample = s.audio.sample(pcm, rate, 0.83);
        } catch {
          s.mute();
        }
      }
      if (!sample) message.textContent = tr("Siga as luzes.", "Follow the lights.");
      start = playhead(s, sample, 0, notify);
      play.innerHTML = icon("pause");
      play.setAttribute("aria-pressed", "true");
      let head = -1;
      const tick = () => {
        if (start === null || !active()) return stop();
        const t = start();
        if (t >= pcm.length / rate) return stop();
        const point = Math.floor(((t - pickup) * 2) / beat);
        if (point !== head) {
          steps.forEach((el, i) =>
            el.classList.toggle("ct-current", point >= 0 && point < 16 && i === point % 8),
          );
          head = point;
        }
        animation = requestAnimationFrame(tick);
      };
      tick();
    }
    function paint() {
      if (!view || !active()) return;
      const order = ballot(g, options());
      const data = g.getImageData(0, 0, 1080, 1350).data;
      const check = readCutScore(data, 1080, 1350);
      if (
        check.seed !== view.seed ||
        JSON.stringify(check.word) !== JSON.stringify(view.word) ||
        readBeat(data, 1080, 1350) !== rhythm ||
        hearBeat(pcm, rate) !== rhythm
      )
        throw Error("Score mismatch");
      if (!baseAlt) {
        const names = pictureNames(report, tr);
        const lineup = order
          .map((c, i) => String.fromCharCode(65 + i) + " · " + names.names[c.id])
          .join(". ");
        const notes = word.map((n) => labels[n] ?? tr("pausa", "rest")).join(", ");
        baseAlt =
          tr("Double Take. Qual é o logo da TypeSafe? ", "Double Take. Which is the TypeSafe logo? ") +
          lineup +
          tr(". Notas do cartão — ", ". Card notes — ") +
          notes +
          tr(
            ". As dezesseis barras lilases guardam o embaralhamento. Abra a imagem no Remix para ouvir.",
            ". Sixteen lavender bars encode the shuffle. Open the image in Remix to hear it.",
          );
      }
      alt =
        baseAlt +
        (rhythm
          ? tr(" Batida. ", " Drums. ") +
            [...rhythm].map((x) => (x === "1" ? tr("toque", "tap") : tr("pausa", "rest"))).join(", ") +
            "."
          : "");
      canvas.setAttribute("aria-label", alt);
      find("png").disabled = find("alt").disabled = find("gif").disabled = false;
    }
    function update() {
      stop();
      gif.reset();
      url = baseUrl ? baseUrl + beatSuffix(rhythm) : "";
      text = lead + (url ? "\n" + url : "");
      showText(text);
      pcm = beatCut(word, report.seed, rhythm);
      audio = waveFile(pcm);
      steps.forEach((el, i) => el.setAttribute("aria-pressed", String(rhythm?.[i] === "1")));
      if (pass) find("remove").disabled = !rhythm;
      if (view) {
        try {
          paint();
        } catch {
          pictureFailed();
        }
      }
    }
    const visibility = () => {
      stop();
      gif.stopPreview();
    };
    dialog.addEventListener(
      "close",
      () => {
        stop();
        gif.reset();
        reader.close();
        document.removeEventListener("visibilitychange", visibility);
      },
      { once: true },
    );
    document.addEventListener("visibilitychange", visibility);
    if (pass) {
      play.onclick = audition;
      steps.forEach(
        (el, i) =>
          (el.onclick = () => {
            const list = [...(rhythm ?? "00000000")];
            list[i] = list[i] === "1" ? "0" : "1";
            rhythm = list.join("");
            state.savePattern(rhythm);
            update();
            if (!s.audio.enabled && !s.audio.userMuted && s.audio.available) s.listen();
            if (s.audio.enabled) s.audio.sample(beatHit(+list[i]), rate);
            message.textContent = baseUrl
              ? tr("Batida no convite, PNG, GIF e WAV.", "Beat added to the invite, PNG, GIF and WAV.")
              : tr("Envie o PNG, GIF ou WAV com a legenda.", "Send a PNG, GIF or WAV with the caption.");
          }),
      );
      find("remove").onclick = () => {
        rhythm = null;
        state.savePattern(null);
        update();
        message.textContent = tr("Batida removida.", "Drums removed.");
        steps[0].focus();
      };
    }
    find("wav").onclick = () => s.download("duet.wav", new Blob([audio], { type: "audio/wav" }));
    find("png").disabled = find("alt").disabled = true;
    find("png").onclick = () => s.download("duet.png", canvas);
    update();
    Promise.all([reader.read(audio), bird.decode(), document.fonts.ready])
      .then(([found]) => {
        if (!active() || !found) return;
        view = found;
        paint();
      })
      .catch(pictureFailed)
      .finally(() => reader.close());
    for (const id of ["all", "alt", "url"]) {
      const b = find(id);
      if (!b) continue;
      b.onclick = async () => {
        const value = id === "all" ? text : id === "url" ? url : alt;
        showText(value);
        try {
          await navigator.clipboard.writeText(value);
          message.textContent =
            id === "all" && !baseUrl
              ? tr("Anexe o PNG, GIF ou WAV.", "Attach the PNG, GIF or WAV.")
              : tr("Copiado!", "Copied!");
        } catch {
          box.focus();
          box.select();
          message.textContent = tr("Copie o texto selecionado.", "Copy the selected text.");
        }
      };
    }
    return;
  }
  const w = state.word;
  if (state.hard) {
    panel.innerHTML =
      tag +
      `<h2 id="dialog-title">${tr("Até a <em>bateria.</em>", "Even the <em>drums.</em>")}</h2>
     <p>${state.origin === "film" ? tr("O jogo abriu o MP4 e extraiu o áudio da primeira cena. Cada tecla zera o mesmo tempo nas duas repetições, sem encurtar a gravação.", "The game decoded the MP4 and took the first scene’s sound. Each key zeroes the same beat in both repeats without shortening it.") : tr("Recriamos a primeira faixa localmente. A tecla silencia o tempo inteiro nas duas repetições.", "The first take was recreated on your device. Each key silences the entire beat in both repeats.")}</p>
     <p>${tr("Cada tempo guarda uma pista musical e sinos que ajudam a recuperar os vizinhos. Dois tempos bastam para reconstruir o embaralhamento e propor um único símbolo. A referência só entra na conferência.", "Each beat holds a musical clue and extra bells that help recover its neighbours. Two beats recover the shuffle and point to one shape. The reference only enters at the pixel check.")}</p>
     <h3>${tr("Apague três tempos", "Mute three beats")}</h3>
     <p>${tr("Sem o embaralhamento, o leitor para. Na cena final, a banda volta e os sinos também. Com eles, uma nota da melodia reduz a escolha a três símbolos.", "Without the shuffle, the reader stops. In the finale, the backing and its bells return. With those bells, one lead note narrows the choice to three shapes.")}</p>
     <div class="links">${btn("mix", icon("vinyl") + "Remix")}${btn("cut", icon("note") + tr("Jogar dueto", "Play duet"))}</div>`;
    return;
  }
  const correct = s.live && report.result.corrected === null;
  panel.innerHTML =
    tag +
    `<h2 id="dialog-title">${tr("Por que <em>duas?</em>", "Why <em>two?</em>")}</h2>
    <p>${tr("Toque nas letras para ligar ou apagar linhas. Toque numa forma para ouvir suas quatro notas.", "Tap letters to switch lines on or off. Tap a shape to hear its four notes.")}</p>
    <div class="is-demo"></div>
    <p>${tr(
      "Cada linha reúne três das nove formas da foto. Mesmo quando a diagonal sai por uma borda, ela continua do outro lado. Duas rodadas sempre se cruzam em uma forma só.",
      "Each line connects three of the nine shapes from the photo. Diagonals wrap around the edges. Pick any two rounds and their lines meet at just one shape.",
    )}</p>
    <h3>${tr("Teste com o seu WAV", "Test your WAV")}</h3>
    <p>${tr("As pausas tiram a melodia das duas repetições. Dezesseis sinos guardam o embaralhamento. O leitor usa o som e a foto. Só depois do palpite ele pode comparar com a referência.", "A cut removes the melody from both repeats. Sixteen chimes carry the shuffle. The reader uses the audio and photo. Only after a proposal can it check the reference.")}</p>
    <div class="note">${correct ? tr("Uma requisição gravada ao Jev deu as quatro escolhas corretas. Os cortes e as trocas são seus.", "One recorded Jev request gave four correct picks. Cuts and swaps are yours.") : s.live ? tr("Nesta execução o jogo usa a sequência corrigida. O registro mantém as respostas originais.", "This game uses the corrected sequence. The replay keeps the original picks.") : tr("Rodada local sem chamada ao Jev.", "Local run. No Jev request.")}</div>
    <div class="links">
     ${!s.packet.archive ? `<a target="_blank" rel="noopener noreferrer" href="example/Receiver.html?lang=${tr("pt", "en")}">${tr("Abrir leitor", "Open receiver")}${icon("external")}</a>` : ""}
     ${btn("proof", icon("scan") + (s.live ? tr("Ver execução original do Jev", "View Jev's original run") : tr("Busca original", "Original run")))}
     ${btn("mix", icon("vinyl") + "Remix")}
    </div>`;
  intersection(q(".is-demo"), s, w);
}
